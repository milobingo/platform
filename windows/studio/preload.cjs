const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('studio', {
  status: () => ipcRenderer.invoke('studio:status'),
  nativeFrame: (role, lastId) => ipcRenderer.invoke('studio:native-frame', role, lastId),
  action: (name, data) => ipcRenderer.invoke('studio:action', name, data),
});
