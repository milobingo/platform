const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('studio', {
  status: () => ipcRenderer.invoke('studio:status'),
  action: (name, data) => ipcRenderer.invoke('studio:action', name, data),
});
