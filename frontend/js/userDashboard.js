document.addEventListener('DOMContentLoaded', async () => {
  const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
  if (!token) {
    alert("You must be logged in.");
    window.location.href = "login.html";
    return;
  }

  try {
    const res = await fetch('/api/queues/my-entries', {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.message || "Failed to load queue entries");
    }

    const entries = result.data;
    const active = entries.length;
    const completed = result.stats?.completed || 0;
    const cancelled = result.stats?.cancelled || 0;
    const noShow = result.stats?.noShow || 0;


// Update counts in DOM
document.getElementById('activeTokens').textContent = active;
document.getElementById('completed').textContent = completed;
document.getElementById('cancelled').textContent = cancelled;
document.getElementById('noShows').textContent = noShow;


    if (entries.length === 0) {
      // Show empty state
      document.getElementById('emptyState').style.display = 'flex';
      document.getElementById('queueDetails').classList.add('hidden');
    } else {
      const entry = entries[0]; // Only show the first active queue
      document.getElementById('queueName').textContent = entry.queueId.name;
      document.getElementById('tokenNumber').textContent = entry.tokenNumber;
      document.getElementById('tokensAway').textContent = entry.tokensAway;
      document.getElementById('estimatedWait').textContent = `~${entry.estimatedWaitTime} mins`;

      // Show OTP if applicable
      if (entry.status === 'otp_sent' || entry.status === 'verified') {
        document.getElementById('otpBlock').style.display = 'block';
        document.getElementById('otpCode').textContent = entry.otp || 'N/A';
      } else {
        document.getElementById('otpBlock').style.display = 'none';
      }

      document.getElementById('queueDetails').classList.remove('hidden');
      document.getElementById('emptyState').style.display = 'none';
    }
  } catch (err) {
    console.error("Error loading dashboard:", err);
    alert("Failed to load dashboard data.");
  }
});
