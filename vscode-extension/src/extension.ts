import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as http from 'http';

const HEALTH_REQ: http.RequestOptions = {
  hostname: '127.0.0.1',
  port: 47321,
  path: '/health',
  timeout: 3000,
};

// On Windows, npm global bins are .cmd wrappers; execFile needs the full name.
const BIN = process.platform === 'win32' ? 'ping-balloon.cmd' : 'ping-balloon';

// Environment passed to every ping-balloon invocation from the extension.
const VSCODE_ENV: NodeJS.ProcessEnv = {
  ...process.env,
  PING_BALLOON_FOCUS_TARGET: 'vscode',
};

let statusBarItem: vscode.StatusBarItem;
let outputChannel: vscode.OutputChannel;
let pollTimer: ReturnType<typeof setInterval> | undefined;

// ── Helpers ───────────────────────────────────────────────────────────────────

function checkOnline(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(HEALTH_REQ, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

function updateStatusBar(online: boolean): void {
  statusBarItem.text    = online ? '$(bell) Ping Balloon' : '$(circle-slash) Ping Balloon';
  statusBarItem.tooltip = online
    ? 'Ping Balloon is running — click for options'
    : 'Ping Balloon is offline — click for options';
}

async function refreshStatus(): Promise<void> {
  updateStatusBar(await checkOnline());
}

function showNotInstalled(): void {
  vscode.window.showErrorMessage(
    'ping-balloon not found. Install it with: npm install -g @quantthieres/ping-balloon',
  );
}

/** Returns the first workspace folder path, or undefined if no workspace is open. */
function getWorkspaceRoot(): string | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

/**
 * Returns the first workspace folder path.
 * Shows an error message and returns undefined when no workspace is open.
 */
function requireWorkspaceRoot(): string | undefined {
  const root = getWorkspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage('No workspace open. Open a project folder first.');
  }
  return root;
}

/** Run ping-balloon and resolve with stdout. Rejects on non-zero exit. */
function run(args: string[], cwd?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    cp.execFile(
      BIN,
      args,
      { env: VSCODE_ENV, cwd, timeout: 12_000 },
      (err, stdout, stderr) => {
        if (err) reject(Object.assign(err, { stderr }));
        else resolve(stdout);
      },
    );
  });
}

/** Run ping-balloon and always resolve — captures stdout/stderr even on error exit. */
function capture(args: string[], cwd?: string): Promise<{ stdout: string; stderr: string; err: cp.ExecFileException | null }> {
  return new Promise((resolve) => {
    cp.execFile(
      BIN,
      args,
      { env: VSCODE_ENV, cwd, timeout: 15_000 },
      (err, stdout, stderr) => resolve({ stdout, stderr, err }),
    );
  });
}

// ── Commands ──────────────────────────────────────────────────────────────────

async function cmdStart(): Promise<void> {
  let errored = false;
  const cwd = getWorkspaceRoot();

  // shell:true handles .cmd resolution on Windows and PATH lookup on all platforms.
  const child = cp.spawn('ping-balloon', ['start'], {
    detached: true,
    stdio: 'ignore',
    shell: true,
    env: VSCODE_ENV,
    ...(cwd ? { cwd } : {}),
  });

  child.on('error', (err: NodeJS.ErrnoException) => {
    errored = true;
    if (err.code === 'ENOENT') showNotInstalled();
    else vscode.window.showErrorMessage(`Failed to start Ping Balloon: ${err.message}`);
  });

  child.unref();

  // Give the error event time to fire before declaring success.
  await new Promise<void>((r) => setTimeout(r, 600));
  if (!errored) {
    vscode.window.showInformationMessage('Ping Balloon started.');
    setTimeout(refreshStatus, 2500);
  }
}

async function cmdCheckStatus(): Promise<void> {
  const online = await checkOnline();
  updateStatusBar(online);
  if (online) {
    vscode.window.showInformationMessage('Ping Balloon is Running.');
  } else {
    vscode.window.showWarningMessage(
      'Ping Balloon is Offline. Use "Ping Balloon: Start" to start it.',
    );
  }
}

async function cmdInstallHooks(): Promise<void> {
  const root = requireWorkspaceRoot();
  if (!root) return;
  try {
    await run(['hooks', 'install'], root);
    vscode.window.showInformationMessage(`Claude Code hooks installed in: ${root}`);
  } catch (err: any) {
    if (err.code === 'ENOENT') showNotInstalled();
    else vscode.window.showErrorMessage(`Hooks install failed: ${err.message}`);
  }
}

async function cmdTestComplete(): Promise<void> {
  try {
    await run(['notify', 'complete'], getWorkspaceRoot());
  } catch (err: any) {
    if (err.code === 'ENOENT') showNotInstalled();
    else vscode.window.showErrorMessage(`Test failed: ${err.message}`);
  }
}

async function cmdTestPermission(): Promise<void> {
  try {
    await run(['notify', 'permission'], getWorkspaceRoot());
  } catch (err: any) {
    if (err.code === 'ENOENT') showNotInstalled();
    else vscode.window.showErrorMessage(`Test failed: ${err.message}`);
  }
}

async function cmdDoctor(): Promise<void> {
  const root = requireWorkspaceRoot();
  if (!root) return;

  outputChannel.clear();
  outputChannel.show(true);
  outputChannel.appendLine(`Workspace: ${root}`);
  outputChannel.appendLine('Running ping-balloon doctor...\n');

  const { stdout, stderr, err } = await capture(['doctor'], root);
  if (stdout) outputChannel.appendLine(stdout);
  if (stderr) outputChannel.appendLine(stderr);

  if (!stdout && !stderr) {
    if (err?.code === 'ENOENT') {
      outputChannel.appendLine('Error: ping-balloon not found.');
      outputChannel.appendLine('Install with: npm install -g @quantthieres/ping-balloon');
    } else if (err) {
      outputChannel.appendLine(`Error: ${err.message}`);
    }
  }
}

async function cmdMenu(): Promise<void> {
  const online = await checkOnline();
  updateStatusBar(online);

  const items: Array<{ label: string; cmd: string }> = [
    { label: 'Start',                        cmd: 'pingBalloon.start' },
    { label: 'Check Status',                 cmd: 'pingBalloon.checkStatus' },
    { label: 'Install Claude Code Hooks',    cmd: 'pingBalloon.installHooks' },
    { label: 'Test Complete Notification',   cmd: 'pingBalloon.testComplete' },
    { label: 'Test Permission Notification', cmd: 'pingBalloon.testPermission' },
    { label: 'Doctor',                       cmd: 'pingBalloon.doctor' },
  ];

  const pick = await vscode.window.showQuickPick(
    items.map((i) => i.label),
    { placeHolder: `Ping Balloon — ${online ? 'Running' : 'Offline'}` },
  );
  if (!pick) return;
  const item = items.find((i) => i.label === pick);
  if (item) vscode.commands.executeCommand(item.cmd);
}

// ── Activation / deactivation ─────────────────────────────────────────────────

export function activate(context: vscode.ExtensionContext): void {
  outputChannel = vscode.window.createOutputChannel('Ping Balloon');

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'pingBalloon.menu';
  updateStatusBar(false);
  statusBarItem.show();

  const cmds: Array<[string, () => unknown]> = [
    ['pingBalloon.start',           cmdStart],
    ['pingBalloon.checkStatus',     cmdCheckStatus],
    ['pingBalloon.installHooks',    cmdInstallHooks],
    ['pingBalloon.testComplete',    cmdTestComplete],
    ['pingBalloon.testPermission',  cmdTestPermission],
    ['pingBalloon.doctor',          cmdDoctor],
    ['pingBalloon.menu',            cmdMenu],
  ];

  context.subscriptions.push(
    statusBarItem,
    outputChannel,
    ...cmds.map(([id, fn]) => vscode.commands.registerCommand(id, fn)),
    { dispose: () => { if (pollTimer) clearInterval(pollTimer); } },
  );

  // Initial status check + periodic refresh every 30 s.
  refreshStatus();
  pollTimer = setInterval(refreshStatus, 30_000);
}

export function deactivate(): void {
  if (pollTimer) clearInterval(pollTimer);
}
