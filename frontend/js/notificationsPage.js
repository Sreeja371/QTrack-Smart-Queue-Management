// frontend/js/notifications.js
class NotificationManager {
  constructor() {
    this.socket = null;
    this.notifications = [];
    this.currentFilter = 'all';
    this.unreadCount = 0;
    this.init();
  }

  async init() {
    await this.initSocket();
    await this.loadNotifications();
    this.setupEventListeners();
    this.updateUnreadCount();
  }

  async initSocket() {
    const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
    if (!token) {
      window.location.href = 'login.html';
      return;
    }

    try {
      // Initialize Socket.IO connection
      this.socket = io(window.location.origin, {
        auth: { token }
      });

      // Join user-specific room
      const userInfo = this.getUserFromToken(token);
      this.socket.emit('join-room', `user-${userInfo.id}`);

      // Listen for real-time notifications
      this.socket.on('notification', (notification) => {
        this.handleNewNotification(notification);
      });

      // Listen for system notifications
      this.socket.on('system-notification', (notification) => {
        this.handleSystemNotification(notification);
      });

      // Connection status
      this.socket.on('connect', () => {
        console.log('Connected to notification service');
        this.showConnectionStatus('connected');
      });

      this.socket.on('disconnect', () => {
        console.log('Disconnected from notification service');
        this.showConnectionStatus('disconnected');
      });

    } catch (error) {
      console.error('Socket connection error:', error);
    }
  }

  getUserFromToken(token) {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      return payload;
    } catch (error) {
      console.error('Error parsing token:', error);
      return null;
    }
  }

  async loadNotifications() {
    try {
      const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
      const response = await fetch('/api/notifications', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const result = await response.json();
        this.notifications = result.data;
        this.renderNotifications();
      }
    } catch (error) {
      console.error('Error loading notifications:', error);
    }
  }

  async updateUnreadCount() {
    try {
      const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
      const response = await fetch('/api/notifications/unread-count', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const result = await response.json();
        this.unreadCount = result.count;
        this.updateUnreadBadge();
      }
    } catch (error) {
      console.error('Error getting unread count:', error);
    }
  }

  handleNewNotification(notification) {
    // Add to notifications array
    this.notifications.unshift(notification);
    
    // Update unread count
    this.unreadCount++;
    this.updateUnreadBadge();
    
    // Show desktop notification if permission granted
    this.showDesktopNotification(notification);
    
    // Show in-app toast
    this.showToast(notification);
    
    // Re-render if on notifications page
    if (window.location.pathname.includes('notifications')) {
      this.renderNotifications();
    }
    
    // Play notification sound
    this.playNotificationSound(notification.priority);
  }

  handleSystemNotification(notification) {
    this.showToast({
      ...notification,
      type: 'system'
    });
  }

  showDesktopNotification(notification) {
    if (Notification.permission === 'granted') {
      new Notification(notification.title, {
        body: notification.message,
        icon: '/assets/logo.png',
        tag: notification.id
      });
    }
  }

  showToast(notification) {
    const toast = document.createElement('div');
    toast.className = `toast toast-${notification.priority || 'medium'}`;
    toast.innerHTML = `
      <div class="toast-content">
        <div class="toast-header">
          <strong>${notification.title}</strong>
          <button class="toast-close" onclick="this.parentElement.parentElement.parentElement.remove()">&times;</button>
        </div>
        <div class="toast-body">${notification.message}</div>
      </div>
    `;

    document.body.appendChild(toast);

    // Auto remove after delay
    setTimeout(() => {
      if (toast.parentElement) {
        toast.remove();
      }
    }, notification.priority === 'urgent' ? 10000 : 5000);
  }

  playNotificationSound(priority) {
    const audio = new Audio();
    switch (priority) {
      case 'urgent':
        audio.src = '/assets/sounds/urgent.mp3';
        break;
      case 'high':
        audio.src = '/assets/sounds/high.mp3';
        break;
      default:
        audio.src = '/assets/sounds/default.mp3';
    }
    audio.play().catch(e => console.log('Could not play sound:', e));
  }

  setupEventListeners() {
    // Filter tabs
    document.querySelectorAll('.filter-tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        const filter = e.target.dataset.filter;
        this.setFilter(filter);
      });
    });

    // Mark all as read
    const markAllBtn = document.querySelector('.mark-all-read');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', () => this.markAllAsRead());
    }

    // Request desktop notification permission
    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }

  setFilter(filter) {
    this.currentFilter = filter;
    
    // Update active tab
    document.querySelectorAll('.filter-tab').forEach(tab => {
      tab.classList.remove('active');
    });
    document.querySelector(`[data-filter="${filter}"]`).classList.add('active');
    
    this.renderNotifications();
  }

  renderNotifications() {
    const container = document.getElementById('notifications-list');
    const emptyState = document.getElementById('empty-state');
    
    if (!container) return;

    let filteredNotifications = this.notifications;

    // Apply filters
    switch (this.currentFilter) {
      case 'unread':
        filteredNotifications = this.notifications.filter(n => !n.read);
        break;
      case 'queue':
        filteredNotifications = this.notifications.filter(n => 
          ['queue_joined', 'token_ready', 'token_advanced', 'threshold'].includes(n.type)
        );
        break;
      case 'system':
        filteredNotifications = this.notifications.filter(n => 
          ['system', 'maintenance'].includes(n.type)
        );
        break;
    }

    if (filteredNotifications.length === 0) {
      container.style.display = 'none';
      emptyState.style.display = 'block';
      return;
    }

    container.style.display = 'block';
    emptyState.style.display = 'none';

    container.innerHTML = filteredNotifications.map(notification => `
      <li class="notification-item ${!notification.read ? 'unread' : ''}" data-id="${notification.id}">
        <div class="notification-icon ${notification.priority}">
          ${this.getNotificationIcon(notification.type)}
        </div>
        <div class="notification-content">
          <div class="notification-header">
            <h4 class="notification-title">${notification.title}</h4>
            <span class="notification-time">${this.formatTime(notification.timestamp || notification.createdAt)}</span>
          </div>
          <p class="notification-message">${notification.message}</p>
          ${notification.data ? this.renderNotificationData(notification.data) : ''}
        </div>
        <div class="notification-actions">
          ${!notification.read ? `<button class="mark-read-btn" onclick="notificationManager.markAsRead('${notification.id}')">Mark Read</button>` : ''}
        </div>
      </li>
    `).join('');
  }

  getNotificationIcon(type) {
    const icons = {
      queue_joined: '🎫',
      token_ready: '✅',
      token_advanced: '⏭️',
      threshold: '⚡',
      otp_sent: '🔐',
      system: '⚙️',
      maintenance: '🔧'
    };
    return icons[type] || '📢';
  }

  renderNotificationData(data) {
    if (!data) return '';
    
    return `
      <div class="notification-data">
        ${data.tokenNumber ? `<span class="data-item">Token: #${data.tokenNumber}</span>` : ''}
        ${data.tokensAway !== undefined ? `<span class="data-item">Tokens Away: ${data.tokensAway}</span>` : ''}
        ${data.estimatedWaitTime ? `<span class="data-item">Est. Wait: ${Math.round(data.estimatedWaitTime)} min</span>` : ''}
      </div>
    `;
  }

  formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return date.toLocaleDateString();
  }

  async markAsRead(notificationId) {
    try {
      const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
      const response = await fetch(`/api/notifications/${notificationId}/read`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        // Update local notification
        const notification = this.notifications.find(n => n.id === notificationId);
        if (notification) {
          notification.read = true;
          this.unreadCount = Math.max(0, this.unreadCount - 1);
          this.updateUnreadBadge();
          this.renderNotifications();
        }
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  }

  async markAllAsRead() {
    try {
      const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
      const response = await fetch('/api/notifications/mark-all-read', {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        this.notifications.forEach(n => n.read = true);
        this.unreadCount = 0;
        this.updateUnreadBadge();
        this.renderNotifications();
      }
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  }

  updateUnreadBadge() {
    const badges = document.querySelectorAll('.notification-badge');
    badges.forEach(badge => {
      if (this.unreadCount > 0) {
        badge.textContent = this.unreadCount > 99 ? '99+' : this.unreadCount;
        badge.style.display = 'inline';
      } else {
        badge.style.display = 'none';
      }
    });
  }

  showConnectionStatus(status) {
    const indicator = document.querySelector('.connection-status');
    if (indicator) {
      indicator.className = `connection-status ${status}`;
      indicator.textContent = status === 'connected' ? '🟢 Connected' : '🔴 Disconnected';
    }
  }
}

// Initialize notification manager when page loads
let notificationManager;
document.addEventListener('DOMContentLoaded', () => {
  notificationManager = new NotificationManager();
});

// Global functions for HTML onclick handlers
function markAllAsRead() {
  if (notificationManager) {
    notificationManager.markAllAsRead();
  }
}