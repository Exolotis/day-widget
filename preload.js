// Gives the Day page one small thing: a way to tell the window how tall the card is.
// Its presence also tells the page it is running as the desktop widget.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desk', { resize: h => ipcRenderer.send('resize', h) });
