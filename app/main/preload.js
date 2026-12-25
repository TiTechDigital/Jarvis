'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const names = ['hello', 'text', 'listen', 'stop', 'answer', 'spoken', 'get-parts', 'connect', 'connect-cancel', 'connect-code', 'brains', 'save', 'try-voice', 'notes-open', 'notes-pick', 'folder', 'log-open', 'window', 'camera', 'teach', 'learned', 'unlearn', 'teach-phrase', 'school', 'study', 'intro-lines', 'badge', 'level', 'mic', 'eyes', 'update', 'morning', 'wakes', 'night', 'meeting', 'home', 'undo', 'mission', 'who', 'skills', 'whatsnew', 'tune', 'sharing', 'shown', 'first', 'again', 'phone', 'phone-line', 'far'];
contextBridge.exposeInMainWorld('him', { ask: (n, ...a) => names.includes(n) ? ipcRenderer.invoke(n, ...a) : Promise.reject(new Error('no')), on: (f) => ipcRenderer.on('ui', (_, m) => f(m)), lang: ipcRenderer.sendSync('lang') });
ipcRenderer.on('voice', (e) => window.postMessage('voice-port', '*', e.ports));
