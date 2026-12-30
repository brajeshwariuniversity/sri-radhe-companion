// the only bridge between the page and Windows: show the window, switch the helper on/off, know if started hidden
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sriRadhe', {
  hidden: process.argv.includes('--sr-hidden'),
  show: () => ipcRenderer.send('sr-show'),
  wait: () => ipcRenderer.send('sr-wait'), // close the window but keep listening for the phone
  setHelper: (on) => ipcRenderer.send('sr-helper', !!on),
  helperOn: () => ipcRenderer.invoke('sr-helper-get'),
});
