// frontend/sw.js - Service Worker for background notifications
const CACHE_NAME = 'qtrack-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/userDashboard.html',
  '/joinQueue.html',
  '/css/style.css',
  '/js/userDashboard.js',
  '/js/joinQueue.js',
  '/assets/icons/icon-192x192.png',
  '/assets/icons/icon-512x512.png'
];

// Install event - cache resources
self.addEventListener('install', (event) => {
  console.log('Service Worker installing...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Opened cache');
        return cache.addAll(urlsToCache);
      })
      .catch((error) => {
        console.error('Failed to cache resources:', error);
      })
  );
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('Service Worker activating...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Replace your fetch event listener with this fixed version:
self.addEventListener('fetch', (event) => {
  // Skip Socket.IO requests - let them go directly to network
  if (event.request.url.includes('socket.io')) {
    return;
  }
  
  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        // Return cached version or fetch from network
        return response || fetch(event.request);
      })
      .catch((error) => {
        console.error('Fetch error:', error);
        
        // Always return a valid Response object
        if (event.request.destination === 'document') {
          // Try to return offline page, fallback to basic response
          return caches.match('/offline.html').then((offlineResponse) => {
            return offlineResponse || new Response(
              '<html><body><h1>Offline</h1><p>No network connection</p></body></html>',
              { 
                status: 200,
                headers: { 'Content-Type': 'text/html' }
              }
            );
          });
        }
        
        // For other requests, return a basic error response
        return new Response('Network error', { 
          status: 503,
          statusText: 'Service Unavailable'
        });
      })
  );
});

// Push event - handle push notifications
self.addEventListener('push', (event) => {
  console.log('Push event received:', event);
  
  let notificationData = {
    title: 'QTrack Notification',
    body: 'You have a new queue update',
    icon: '/assets/icons/icon-192x192.png',
    badge: '/assets/icons/badge.png',
    tag: 'qtrack-notification',
    requireInteraction: false
  };

  if (event.data) {
    try {
      const data = event.data.json();
      notificationData = { ...notificationData, ...data };
    } catch (error) {
      console.error('Error parsing push data:', error);
      notificationData.body = event.data.text() || notificationData.body;
    }
  }

  const notificationPromise = self.registration.showNotification(
    notificationData.title,
    {
      body: notificationData.body,
      icon: notificationData.icon,
      badge: notificationData.badge,
      tag: notificationData.tag,
      requireInteraction: notificationData.requireInteraction,
      vibrate: notificationData.vibrate || [200, 100, 200],
      actions: notificationData.actions || [
        { action: 'view', title: 'View' },
        { action: 'dismiss', title: 'Dismiss' }
      ],
      data: {
        url: notificationData.url || '/userDashboard.html',
        queueId: notificationData.queueId,
        tokenNumber: notificationData.tokenNumber,
        timestamp: new Date().toISOString()
      }
    }
  );

  event.waitUntil(notificationPromise);
});

// Notification click event
self.addEventListener('notificationclick', (event) => {
  console.log('Notification clicked:', event);
  
  event.notification.close();

  const action = event.action;
  const notificationData = event.notification.data || {};
  
  let urlToOpen = '/userDashboard.html';
  
  switch (action) {
    case 'view':
      urlToOpen = notificationData.url || '/userDashboard.html';
      break;
    case 'acknowledge':
      // Send acknowledgment to server
      sendAcknowledgment(notificationData);
      urlToOpen = '/userDashboard.html';
      break;
    case 'cancel':
      urlToOpen = `/cancelToken.html?queueId=${notificationData.queueId}`;
      break;
    case 'reschedule':
      urlToOpen = `/reschedule.html?queueId=${notificationData.queueId}`;
      break;
    case 'dismiss':
      return; // Don't open any URL
    default:
      urlToOpen = notificationData.url || '/userDashboard.html';
  }

  const promiseChain = clients.matchAll({
    type: 'window',
    includeUncontrolled: true
  }).then((windowClients) => {
    // Check if there's already a window/tab open with the target URL
    for (let i = 0; i < windowClients.length; i++) {
      const client = windowClients[i];
      if (client.url.includes(urlToOpen.split('?')[0]) && 'focus' in client) {
        return client.focus();
      }
    }
    
    // If no existing window, open a new one
    if (clients.openWindow) {
      return clients.openWindow(urlToOpen);
    }
  });

  event.waitUntil(promiseChain);
});

// Background sync event (for offline actions)
self.addEventListener('sync', (event) => {
  console.log('Background sync event:', event.tag);
  
  if (event.tag === 'queue-status-sync') {
    event.waitUntil(syncQueueStatus());
  } else if (event.tag === 'notification-acknowledgment') {
    event.waitUntil(syncNotificationAcknowledgments());
  }
});

// Message event - communication with main thread
self.addEventListener('message', (event) => {
  console.log('Service Worker received message:', event.data);
  
  const { type, data } = event.data;
  
  switch (type) {
    case 'SHOW_NOTIFICATION':
      showNotification(data);
      break;
    case 'UPDATE_BADGE':
      updateBadgeCount(data.count);
      break;
    case 'CLEAR_NOTIFICATIONS':
      clearNotificationsByTag(data.tag);
      break;
    default:
      console.log('Unknown message type:', type);
  }
});

// Helper functions
async function showNotification(data) {
  try {
    await self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon || '/assets/icons/icon-192x192.png',
      badge: data.badge || '/assets/icons/badge.png',
      tag: data.tag,
      requireInteraction: data.requireInteraction || false,
      vibrate: data.vibrate || [200, 100, 200],
      actions: data.actions || [],
      data: data.data || {}
    });
  } catch (error) {
    console.error('Error showing notification:', error);
  }
}

async function updateBadgeCount(count) {
  if ('setAppBadge' in navigator) {
    try {
      await navigator.setAppBadge(count);
    } catch (error) {
      console.error('Error setting app badge:', error);
    }
  }
}

async function clearNotificationsByTag(tag) {
  try {
    const notifications = await self.registration.getNotifications({ tag });
    notifications.forEach(notification => notification.close());
  } catch (error) {
    console.error('Error clearing notifications:', error);
  }
}

async function sendAcknowledgment(notificationData) {
  try {
    // This would typically send an API request to acknowledge the notification
    // For now, we'll just log it and potentially queue it for background sync
    console.log('Acknowledging notification:', notificationData);
    
    // Store acknowledgment for background sync if offline
    const acknowledgment = {
      queueId: notificationData.queueId,
      tokenNumber: notificationData.tokenNumber,
      timestamp: new Date().toISOString(),
      action: 'acknowledge'
    };
    
    // Try to send immediately, fallback to background sync
    try {
      await fetch('/api/notifications/acknowledge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await getStoredToken()}`
        },
        body: JSON.stringify(acknowledgment)
      });
    } catch (error) {
      // Store for background sync
      await storeForBackgroundSync('notification-acknowledgment', acknowledgment);
    }
  } catch (error) {
    console.error('Error sending acknowledgment:', error);
  }
}

async function syncQueueStatus() {
  try {
    // Sync queue status when back online
    const response = await fetch('/api/queues/my-entries', {
      headers: {
        'Authorization': `Bearer ${await getStoredToken()}`
      }
    });
    
    if (response.ok) {
      const data = await response.json();
      // Broadcast updated data to all clients
      const clients = await self.clients.matchAll();
      clients.forEach(client => {
        client.postMessage({
          type: 'QUEUE_STATUS_UPDATED',
          data: data
        });
      });
    }
  } catch (error) {
    console.error('Error syncing queue status:', error);
  }
}

async function syncNotificationAcknowledgments() {
  try {
    // Get stored acknowledgments and send them
    const acknowledgments = await getStoredData('notification-acknowledgment');
    
    for (const ack of acknowledgments) {
      await fetch('/api/notifications/acknowledge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await getStoredToken()}`
        },
        body: JSON.stringify(ack)
      });
    }
    
    // Clear stored acknowledgments after successful sync
    await clearStoredData('notification-acknowledgment');
  } catch (error) {
    console.error('Error syncing acknowledgments:', error);
  }
}

// Storage helper functions
async function getStoredToken() {
  // Service workers can't access localStorage directly
  // We'll need to get this from the main thread via postMessage
  return new Promise((resolve) => {
    // For now, return empty string - in production you'd implement proper token storage
    resolve('');
  });
}
async function storeForBackgroundSync(type, data) {
  // Store data for background sync - would use IndexedDB in real implementation
  console.log('Storing for background sync:', type, data);
}

async function getStoredData(type) {
  // Get stored data - would use IndexedDB in real implementation
  return [];
}

async function clearStoredData(type) {
  // Clear stored data - would use IndexedDB in real implementation
  console.log('Clearing stored data:', type);
}