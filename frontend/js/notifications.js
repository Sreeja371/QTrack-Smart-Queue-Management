// frontend/js/notifications.js

// Connect to Socket.io
const socket = io();

// Load token and user info from local/session storage
const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
const userData = JSON.parse(localStorage.getItem("qtrack_user") || '{}');

// Register for notifications only if logged in
if (token && userData.id) {
  socket.emit('join-user', userData.id);
  console.log(`Joined user room: user-${userData.id}`);
} else {
  console.warn("User not authenticated. Notifications disabled.");
}

// Request Notification Permission
if ('Notification' in window && Notification.permission !== 'granted') {
  Notification.requestPermission().then(permission => {
    console.log("Notification permission:", permission);
  });
}

// Handle notification from server via socket.io
socket.on("notification", (payload) => {
  console.log("Received real-time notification:", payload);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready.then((registration) => {
      registration.active.postMessage({
        type: 'SHOW_NOTIFICATION',
        data: {
          title: payload.data.title,
          body: payload.data.body,
          icon: payload.data.icon || '/assets/icons/icon-192x192.png',
          badge: payload.data.badge || '/assets/icons/badge.png',
          tag: payload.data.tag || `queue-update-${Date.now()}`,
          requireInteraction: payload.data.requireInteraction || false,
          vibrate: payload.data.vibrate || [200, 100, 200],
          actions: payload.data.actions || [],
          data: payload.data.data || {}
        }
      });
    });
  }
});


// Optional: Handle real-time updates
socket.on('queue-update', (payload) => {
  console.log("Queue update received:", payload);
  // Broadcast to other scripts/pages if needed
  window.dispatchEvent(new CustomEvent('queueUpdate', { detail: payload }));
});

// Optional: Play alert sound for web notification
function playNotificationSound() {
  const audio = new Audio('/assets/sounds/notify.mp3');
  audio.play().catch((err) => console.warn("Notification sound error:", err));
}
