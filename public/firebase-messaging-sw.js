importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAvTiisExVv0LMcuop8t4bVD7WD5s4KOYw',
  projectId: 'xensyisme',
  appId: '1:312551559160:web:2b1578f6249ef6a798900d',
  messagingSenderId: '312551559160',
});
firebase.messaging();
