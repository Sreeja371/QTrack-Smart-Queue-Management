document.addEventListener("DOMContentLoaded", () => {
  const tokenGrid = document.querySelector(".tokens-grid");
  const otpModal = document.getElementById("otpModal");
  const tokenNumberSpan = document.getElementById("tokenNumber");
  const otpForm = document.getElementById("otpForm");
  const otpInput = document.getElementById("otpInput");
  const otpMessage = document.getElementById("otpMessage");

  let currentTokenId = null;
  const token = localStorage.getItem("qtrack_token");

  // Check authentication
  if (!token) {
    alert("Authentication required");
    window.location.href = "login.html";
    return;
  }

  // Status styling
  function getStatusClass(status) {
    const statusMap = {
      waiting: "waiting",
      active: "active", 
      otp_sent: "otp-sent",
      verified: "verified",
      called: "called",
      cancelled: "cancelled",
      // Add more status mappings
      pending: "waiting",
      joined: "waiting",
      in_queue: "waiting",
      queued: "waiting",
      ready: "active",
      notified: "active"
    };
    return statusMap[status] || "unknown";
  }

  // Render token card with enhanced display
  function renderTokenCard(token) {
    const card = document.createElement("div");
    card.className = `token-card ${getStatusClass(token.status)}`;
    
    // Add debug indicator if present
    const debugBadge = token._debug ? '<span class="debug-badge">DEBUG</span>' : '';
    
    card.innerHTML = `
      <div class="token-header">
        <span class="token-number">#${token.tokenNumber}</span>
        <span class="status-badge ${getStatusClass(token.status)}">${token.status.toUpperCase()}</span>
        ${debugBadge}
      </div>
      <div class="token-info">
        <div class="info-row">
          <strong>Queue:</strong> ${token.queueId?.name || 'N/A'}
        </div>
        <div class="info-row">
          <strong>Customer:</strong> ${token.customerId?.name || token.customerId?.phone || 'Anonymous'}
        </div>
        <div class="info-row">
          <strong>Created:</strong> ${new Date(token.createdAt).toLocaleString()}
        </div>
        <div class="info-row">
          <strong>Position:</strong> ${token.position || token.tokensAway || 0}
        </div>
         
      </div>
      <div class="token-actions">
        ${token.status === "otp_sent" ? 
          `<button class="verify-btn" onclick="openOtpModal('${token._id}', '${token.tokenNumber}')">Verify OTP</button>` : ''}
        ${token.status === "waiting" || token.status === "active" || token.status === "pending" || token.status === "joined" ? 
          `<button class="call-btn" onclick="callToken('${token.queueId?._id || token.queueId}')">Call Next</button>` : ''}
        ${!['called', 'cancelled', 'served', 'completed'].includes(token.status) ? 
          `<button class="cancel-btn" onclick="cancelToken('${token._id}')">Cancel</button>` : ''}
      </div>
    `;
    
    return card;
  }

  // Render tokens to grid
  function renderTokens(tokens) {
    console.log('Rendering tokens:', tokens);
    
    if (!tokens || tokens.length === 0) {
      tokenGrid.innerHTML = '<div class="no-tokens">No tokens found</div>';
      return;
    }

    tokenGrid.innerHTML = '';
    
    tokens.forEach(token => {
      const card = renderTokenCard(token);
      tokenGrid.appendChild(card);
    });
    
    console.log(`Rendered ${tokens.length} tokens to grid`);
  }

  // Enhanced fetch function with better error handling
  async function fetchActiveTokens() {
    console.log('Fetching active tokens...');
    
    // Start with the most likely endpoint
    try {
      console.log('Trying primary endpoint: /api/queues/my-entries');
      const response = await fetch('/api/queues/my-entries', {
        headers: { 
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      });

      console.log('Primary endpoint response status:', response.status);

      if (response.ok) {
        const result = await response.json();
        console.log('Primary endpoint response:', JSON.stringify(result, null, 2));
        
        if (result.success && result.data) {
          if (result.data.length > 0) {
            console.log("Found tokens, rendering...");
            renderTokens(result.data);
            return;
          } else {
            console.log("No tokens in primary response");
            
            // If debug info is present, show it
            if (result.debug) {
              tokenGrid.innerHTML = `
                <div class="debug-info">
                  <h3>Debug Information</h3>
                  <p>${result.debug.message}</p>
                  <p>Total entries in database: ${result.debug.totalEntries}</p>
                  <p>Active statuses checked: ${result.debug.activeStatuses.join(', ')}</p>
                </div>
              `;
              return;
            }
          }
        }
      } else {
        console.log('Primary endpoint failed:', response.status, response.statusText);
      }
    } catch (error) {
      console.error('Primary endpoint error:', error);
    }

    // Fallback: Try admin endpoint if user might be admin
    try {
      console.log('Trying admin fallback: /api/queues/all-entries');
      const response = await fetch('/api/queues/all-entries', {
        headers: { 
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Admin endpoint response:', result);
        
        if (result.success && result.data && result.data.length > 0) {
          console.log("Found tokens via admin endpoint, rendering...");
          renderTokens(result.data);
          return;
        }
      }
    } catch (error) {
      console.error('Admin endpoint error:', error);
    }

    // No tokens found from any endpoint
    console.log('No tokens found from any endpoint');
    tokenGrid.innerHTML = `
      <div class="no-tokens">
        <h3>No Active Tokens Found</h3>
        <p>This could be because:</p>
        <ul>
          <li>You don't have any active queue entries</li>
          <li>Your tokens have a different status than expected</li>
          <li>There's a data synchronization issue</li>
        </ul>
        <button onclick="window.location.reload()" class="refresh-btn">Refresh Page</button>
      </div>
    `;
  }

  // Add cancel token function
  window.cancelToken = async (tokenId) => {
    if (!confirm("Are you sure you want to cancel this token?")) return;

    try {
      const response = await fetch(`/api/queues/cancel/${tokenId}`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      });

      if (response.ok) {
        console.log("Token cancelled successfully");
        fetchActiveTokens(); // Refresh the list
      } else {
        const error = await response.json();
        alert(`Failed to cancel token: ${error.message || error.error}`);
      }
    } catch (error) {
      console.error("Cancel token error:", error);
      alert("Failed to cancel token");
    }
  };

  // Open OTP verification modal
  window.openOtpModal = (tokenId, tokenNumber) => {
    currentTokenId = tokenId;
    tokenNumberSpan.textContent = `#${tokenNumber}`;
    otpModal.style.display = "flex";
    otpInput.value = "";
    otpInput.focus();
    hideOtpMessage();
  };

  // Close OTP modal
  window.closeOtpModal = () => {
    otpModal.style.display = "none";
    otpForm.reset();
    hideOtpMessage();
    currentTokenId = null;
  };

  // Handle OTP verification
  otpForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    
    const otp = otpInput.value.trim();
    if (!otp || otp.length !== 6 || !/^\d{6}$/.test(otp)) {
      showOtpMessage("Enter valid 6-digit OTP", "error");
      return;
    }

    try {
      const response = await fetch(`/api/queues/verify-otp/${currentTokenId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ otp })
      });

      const result = await response.json();

      if (response.ok) {
        showOtpMessage("OTP verified successfully!", "success");
        setTimeout(() => {
          closeOtpModal();
          fetchActiveTokens();
        }, 1500);
      } else {
        showOtpMessage(result.message || result.error || "Invalid OTP", "error");
      }
    } catch (error) {
      console.error("OTP verification error:", error);
      showOtpMessage("Verification failed. Try again.", "error");
    }
  });

  // Call token
  window.callToken = async (queueId) => {
    if (!confirm("Call next token in this queue?")) return;

    try {
      const response = await fetch(`/api/queues/${queueId}/advance-token`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      });

      if (response.ok) {
        console.log("Token called successfully");
        fetchActiveTokens();
      } else {
        const error = await response.json();
        alert(`Failed to call token: ${error.message || error.error}`);
      }
    } catch (error) {
      console.error("Call token error:", error);
      alert("Failed to call token");
    }
  };

  // OTP message helpers
  function showOtpMessage(message, type) {
    const messageEl = otpMessage.querySelector(".message-text") || otpMessage;
    messageEl.textContent = message;
    otpMessage.className = `otp-message ${type}`;
    otpMessage.style.display = "block";
  }

  function hideOtpMessage() {
    otpMessage.style.display = "none";
  }

  // Initialize
  console.log('Initializing token management...');
  fetchActiveTokens();

  // Auto-refresh every 30 seconds
  setInterval(() => {
    console.log('Auto-refreshing tokens...');
    fetchActiveTokens();
  }, 30000);

  // Close modal on outside click
  window.addEventListener("click", (e) => {
    if (e.target === otpModal) {
      closeOtpModal();
    }
  });

  // Debug info
  console.log('Token grid element:', tokenGrid);
  console.log('Auth token present:', !!token);
});