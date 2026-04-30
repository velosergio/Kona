var exec = require('cordova/exec');
var SERVICE = 'KonaVosk';
var bridgeStarted = false;

function noop() {}

var listeners = {
  partial: [],
  result: [],
  error: [],
  state: [],
  progress: [],
  install_state: []
};

function emit(type, payload) {
  var arr = listeners[type] || [];
  for (var i = 0; i < arr.length; i++) {
    try {
      arr[i](payload);
    } catch (e) {
      // ignore
    }
  }
}

function startEventBridge() {
  if (bridgeStarted) return;
  bridgeStarted = true;
  exec(
    function (event) {
      if (!event || !event.type) return;
      emit(event.type, event);
    },
    function (err) {
      bridgeStarted = false;
      emit('error', { type: 'error', message: String(err) });
    },
    SERVICE,
    'subscribe',
    []
  );
}

var KonaVosk = {
  init: function (options) {
    options = options || {};
    startEventBridge();
    return new Promise(function (resolve, reject) {
      exec(
        function (res) {
          resolve(res);
        },
        function (err) { reject(err); },
        SERVICE,
        'init',
        [options]
      );
    });
  },

  getInstallState: function () {
    return new Promise(function (resolve, reject) {
      exec(resolve, reject, SERVICE, 'getInstallState', []);
    });
  },

  installModel: function (options) {
    options = options || {};
    startEventBridge();
    return new Promise(function (resolve, reject) {
      exec(resolve, reject, SERVICE, 'installModel', [options]);
    });
  },

  start: function (grammar) {
    var phrases = Array.isArray(grammar) ? grammar : [];
    return new Promise(function (resolve, reject) {
      exec(resolve, reject, SERVICE, 'start', [{ grammar: phrases }]);
    });
  },

  stop: function () {
    return new Promise(function (resolve, reject) {
      exec(resolve, reject, SERVICE, 'stop', []);
    });
  },

  destroy: function () {
    return new Promise(function (resolve, reject) {
      exec(resolve, reject, SERVICE, 'destroy', []);
    });
  },

  requestMicPermission: function () {
    return new Promise(function (resolve, reject) {
      exec(resolve, reject, SERVICE, 'requestMicPermission', []);
    });
  },

  on: function (type, cb) {
    if (!listeners[type] || typeof cb !== 'function') return noop;
    listeners[type].push(cb);
    return function off() {
      var idx = listeners[type].indexOf(cb);
      if (idx !== -1) listeners[type].splice(idx, 1);
    };
  },

  off: function (type, cb) {
    if (!listeners[type]) return;
    var idx = listeners[type].indexOf(cb);
    if (idx !== -1) listeners[type].splice(idx, 1);
  }
};

module.exports = KonaVosk;
