// Scratch replay plugin: runs the screens replay inside the app's plugin host, where the chat extension is loaded. Plain CommonJS; vscode is required only inside activate.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

// The replay request from the environment: null when no OUT is set, else the four paths (missing ones are empty strings).
exports.replayRequest = function replayRequest(env) {
  const out = env.JAWATA_SCREENS_REPLAY_OUT;
  if (!out) return null;
  return {
    out,
    module: env.JAWATA_SCREENS_REPLAY_MODULE || '',
    studio: env.JAWATA_SCREENS_REPLAY_STUDIO || '',
    fixtures: env.JAWATA_SCREENS_REPLAY_FIXTURES || '',
  };
};

exports.activate = function activate(context) {
  const request = exports.replayRequest(process.env);
  if (!request) return;
  const vscode = require('vscode');
  const disposable = vscode.commands.registerCommand('jawataReplay.run', async () => {
    try {
      const chat = vscode.extensions.getExtension('jawata.jawata-chat');
      const api = await chat.activate();
      const owners = api && api.screensOwners;
      if (!owners) throw new Error('jawata.jawata-chat exports no screensOwners');
      const replayModule = require(request.module);
      const { createScreensAdapter } = await import(pathToFileURL(path.join(path.dirname(request.module), '..', 'host', 'screensAdapter.js')).href);
      const portFile = createRequire(request.module).resolve('@jawata/screens-port');
      const { PORT_CALLS, PORT_EVENTS } = await import(pathToFileURL(portFile).href);
      const router = createScreensAdapter({ calls: PORT_CALLS, events: PORT_EVENTS }, owners).port;
      const studioText = fs.readFileSync(request.studio, 'utf8');
      const io = {
        readFile: (file) => fs.readFileSync(file, 'utf8'),
        listJsonFiles: (folder) => fs.readdirSync(folder).filter((name) => name.endsWith('.json')),
        makeDir: (folder) => fs.mkdirSync(folder, { recursive: true }),
        writeFile: (file, text) => fs.writeFileSync(file, text),
      };
      await replayModule.replayStudioCalls(router, studioText, request.fixtures, request.out, io);
    } catch (error) {
      fs.writeFileSync(`${request.out}.error`, String(error && error.message ? error.message : error));
    }
  });
  context.subscriptions.push(disposable);
};
