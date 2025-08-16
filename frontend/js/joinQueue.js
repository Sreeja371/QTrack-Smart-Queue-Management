// Add after line 1
const userId = JSON.parse(localStorage.getItem("qtrack_user") || sessionStorage.getItem("qtrack_user"))?._id;

// Add after setupEventListeners() call
if (userId) {
    socket.emit('join-user', userId);
}
let sampleQueues = [];
let currentQueue = null;

document.addEventListener('DOMContentLoaded', function () {
    loadQueues();
    setupEventListeners();
    startRealTimeUpdates();
    requestNotificationPermission();
});

function setupEventListeners() {
    document.getElementById('searchInput').addEventListener('input', function (e) {
        const searchTerm = e.target.value.toLowerCase();
        filterQueues(searchTerm);
    });

    document.getElementById('joinForm').addEventListener('submit', function (e) {
        e.preventDefault();
        joinQueue();
    });

    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('backToQueuesBtn').addEventListener('click', goBackToQueues);
    document.getElementById('cancelTokenBtn').addEventListener('click', cancelToken);

    document.getElementById('queueModal').addEventListener('click', function (e) {
        if (e.target === this) closeModal();
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && document.getElementById('queueModal').classList.contains('show')) {
            closeModal();
        }
    });
}

async function loadQueues() {
    try {
        const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
        const res = await fetch("/api/queues", {
            headers: { Authorization: `Bearer ${token}` }
        });

        const result = await res.json();

        if (res.ok && result.success && Array.isArray(result.data)) {
            sampleQueues = result.data;
            document.getElementById('loadingState').style.display = 'none';
            renderQueues(sampleQueues);
        } else {
            throw new Error(result.message || "Failed to fetch queues");
        }
    } catch (error) {
        console.error("Error loading queues:", error);
        document.getElementById('loadingState').innerHTML = `<p style="color: red;">${error.message}</p>`;
    }
}

function renderQueues(queues) {
    const container = document.getElementById('queuesGrid');
    container.innerHTML = '';

    queues.forEach(queue => {
        const limit = typeof queue.limit === 'number' ? queue.limit : 50;
        const waiting = typeof queue.stats?.activeEntries === 'number' ? queue.stats.activeEntries : 0;

        const mapped = {
            id: queue._id,
            name: queue.name,
            location: queue.address || "N/A",
            description: queue.description || "No description provided.",
            currentToken: queue.currentToken || "A-0",
            waitingCount: waiting,
            estimatedWait: queue.stats?.averageWaitTime || 10,
            status: queue.status || "active",
            totalSlots: limit,
            availableSlots: limit - waiting
        };


        const queueCard = createQueueCard(mapped);
        container.appendChild(queueCard);
    });
}

function createQueueCard(queue) {
    const card = document.createElement('div');
    card.className = 'queue-card';
    card.onclick = () => openQueueModal(queue);

    const statusClass = `status-${queue.status}`;
    const statusText = {
        'active': 'Active',
        'busy': 'Busy',
        'full': 'Full'
    }[queue.status] || 'Unknown';

    card.innerHTML = `
        <div class="queue-header">
            <div>
                <div class="queue-name">${queue.name}</div>
                <div class="queue-location">📍 ${queue.location}</div>
            </div>
            <div class="queue-status ${statusClass}">${statusText}</div>
        </div>
        <div class="queue-stats">
            <div class="stat-item">
                <span class="stat-value">${queue.currentToken}</span>
                <span class="stat-label">Current</span>
            </div>
            <div class="stat-item">
                <span class="stat-value">${queue.waitingCount}</span>
                <span class="stat-label">Waiting</span>
            </div>
            <div class="stat-item">
                <span class="stat-value">~${queue.estimatedWait}</span>
                <span class="stat-label">Minutes</span>
            </div>
        </div>
        <div style="margin-top: 16px; font-size: 14px; color: #6b7280;">
            ${queue.availableSlots}/${queue.totalSlots} slots available
        </div>
    `;

    return card;
}

function filterQueues(searchTerm) {
    const filtered = sampleQueues.filter(q =>
        q.name.toLowerCase().includes(searchTerm) ||
        (q.address || "").toLowerCase().includes(searchTerm)
    );
    renderQueues(filtered);
}

function openQueueModal(queue) {
    currentQueue = queue;

    document.getElementById('modalQueueName').textContent = queue.name;
    document.getElementById('modalQueueLocation').textContent = '📍 ' + queue.location;
    document.getElementById('modalQueueDescription').textContent = queue.description;
    document.getElementById('modalCurrentToken').textContent = queue.currentToken;
    document.getElementById('modalWaitingCount').textContent = queue.waitingCount;
    document.getElementById('modalEstimatedWait').textContent = `~${queue.estimatedWait}`;

    document.getElementById('queueModal').classList.add('show');
    document.getElementById('joinForm').reset();
    document.getElementById('joinBtn').disabled = false;
}

function closeModal() {
    document.getElementById('queueModal').classList.remove('show');
    currentQueue = null;
}

async function joinQueue() {
  const joinBtn = document.getElementById('joinBtn');
  joinBtn.disabled = true;
  joinBtn.textContent = 'Joining...';

  const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
  if (!token) {
    alert("You must be logged in to join a queue.");
    return;
  }

  const formData = {
    fullName: document.getElementById('fullName').value.trim(),
    contactNumber: document.getElementById('contactNumber').value.trim(),
    emailAddress: document.getElementById('emailAddress').value.trim(),
    notificationMethod: document.getElementById('notificationMethod').value,
    notificationThreshold: parseInt(document.getElementById('notificationThreshold').value || "5")
  };

  if (!formData.notificationMethod) {
    alert("Please select a notification method.");
    joinBtn.disabled = false;
    joinBtn.textContent = 'Join Queue';
    return;
  }

  if (!formData.fullName || !formData.contactNumber || !formData.emailAddress) {
    alert("Please fill out all required fields.");
    joinBtn.disabled = false;
    joinBtn.textContent = 'Join Queue';
    return;
  }

  try {
    const res = await fetch(`/api/queues/${currentQueue.id}/join`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(formData)
    });

    const result = await res.json();

    if (res.ok && result.success) {
      const { tokenNumber, estimatedWaitTime, otp } = result.data;
      showWaitingRoom(tokenNumber, otp || "N/A", estimatedWaitTime);
      closeModal();
    } else {
      throw new Error(result.message || "Could not join the queue.");
    }
  } catch (err) {
    console.error("Error joining queue:", err);
    alert(err.message || "An error occurred.");
  }

  joinBtn.disabled = false;
  joinBtn.textContent = 'Join Queue';
}


function showWaitingRoom(tokenNumber, otp, waitMins) {
    document.getElementById('queuesGrid').style.display = 'none';
    document.querySelector('.page-title').style.display = 'none';
    document.querySelector('.page-subtitle').style.display = 'none';

    document.getElementById('tokenNumber').textContent = tokenNumber;
    document.getElementById('otpCode').textContent = otp;
    document.getElementById('positionInQueue').textContent = Math.floor(waitMins / 3);
    document.getElementById('estimatedWait').textContent = `~${waitMins}`;
    document.getElementById('currentToken').textContent = currentQueue.currentToken;

    document.getElementById('waitingRoom').classList.add('show');
}

function goBackToQueues() {
    document.getElementById('waitingRoom').classList.remove('show');
    document.getElementById('queuesGrid').style.display = 'grid';
    document.querySelector('.page-title').style.display = 'block';
    document.querySelector('.page-subtitle').style.display = 'block';
}

function cancelToken() {
    if (confirm('Are you sure you want to cancel your token?')) {
        alert('Token cancelled.');
        goBackToQueues();
    }
}

function startRealTimeUpdates() {
    setInterval(() => {
        const el = document.getElementById('currentToken');
        if (el && document.getElementById('waitingRoom').classList.contains('show')) {
            const [prefix, number] = el.textContent.split('-');
            const updated = parseInt(number) + 1;
            el.textContent = `${prefix}-${updated}`;

            const pos = document.getElementById('positionInQueue');
            const newPos = Math.max(0, parseInt(pos.textContent) - 1);
            pos.textContent = newPos;
            document.getElementById('estimatedWait').textContent = `~${newPos * 3}`;
        }
        updateQueueStats();
    }, 10000);
}

function updateQueueStats() {
    document.querySelectorAll('.queue-card').forEach(card => {
        const values = card.querySelectorAll('.stat-value');
        if (values.length >= 3) {
            const wait = Math.max(0, parseInt(values[1].textContent) + (Math.floor(Math.random() * 3) - 1));
            values[1].textContent = wait;
            values[2].textContent = `~${Math.max(5, wait * 2)}`;
        }
    });
}

function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
}
