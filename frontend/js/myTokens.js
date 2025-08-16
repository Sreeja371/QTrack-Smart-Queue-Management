document.addEventListener("DOMContentLoaded", async () => {
  const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
  if (!token) {
    window.location.href = "/login.html";
    return;
  }

  const tokenList = document.getElementById("tokensContainer");
  tokenList.innerHTML = "";

  try {
    const response = await fetch("/api/queues/my-entries", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (response.status === 401) {
      localStorage.removeItem("qtrack_token");
      sessionStorage.removeItem("qtrack_token");
      window.location.href = "/login.html";
      return;
    }

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    const entries = await response.json();
    if (!entries.success) {
      throw new Error(entries.message || "Failed to fetch queue entries");
    }

    if (!entries.data.length) {
      tokenList.innerHTML = "<p>You have no active queue entries.</p>";
      return;
    }

    entries.data.forEach((entry) => {
  // ✅ Skip tokens that are no longer active
  if (['cancelled', 'completed', 'no_show'].includes(entry.status)) return;

  const card = document.createElement("div");
  card.className = "token-card";
  card.innerHTML = `
    <p><strong>Queue:</strong> ${entry.queueId.name}</p>
    <p><strong>Token:</strong> ${entry.tokenNumber}</p>
    <p><strong>Position:</strong> ${entry.tokensAway}</p>
    <p><strong>Status:</strong> ${entry.status}</p>
    <p><strong>OTP:</strong> ${entry.otp || "N/A"}</p>
    <div class="token-actions">
      <button class="cancel-btn" data-id="${entry._id}">Cancel</button>
      <button class="reschedule-btn" data-id="${entry._id}">Reschedule</button>
    </div>
  `;
  tokenList.appendChild(card);
});


    document.querySelectorAll(".cancel-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        const confirmCancel = confirm("Are you sure you want to cancel?");
        if (!confirmCancel) return;

        try {
          const response = await fetch(`/api/queues/cancel/${id}`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });

          if (response.status === 401) {
            localStorage.removeItem("qtrack_token");
            sessionStorage.removeItem("qtrack_token");
            window.location.href = "/login.html";
            return;
          }

          const result = await response.json();
          if (!response.ok || !result.success) {
            throw new Error(result.message || "Failed to cancel token");
          }

          alert("Token cancelled successfully");
          window.location.reload(); // ✅ Best fix: reloads and re-fetches entries


        } catch (err) {
          console.error("Cancel error:", err);
          alert(`Failed to cancel token: ${err.message}`);
        }
      });
    });

    document.querySelectorAll(".reschedule-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        const confirmReschedule = confirm(
          "Reschedule will move you to the end of the queue. Proceed?"
        );
        if (!confirmReschedule) return;

        try {
          const response = await fetch(`/api/queues/reschedule/${id}`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });

          if (response.status === 401) {
            localStorage.removeItem("qtrack_token");
            sessionStorage.removeItem("qtrack_token");
            window.location.href = "/login.html";
            return;
          }

          const result = await response.json();
          if (!response.ok || !result.success) {
            throw new Error(result.message || "Failed to reschedule token");
          }

          alert("Token rescheduled successfully");
          location.reload();
        } catch (err) {
          console.error("Reschedule error:", err);
          alert(`Failed to reschedule token: ${err.message}`);
        }
      });
    });
  } catch (err) {
    console.error("Error loading tokens:", err);
    tokenList.innerHTML = "<p>Error loading your tokens.</p>";
    localStorage.removeItem("qtrack_token");
    sessionStorage.removeItem("qtrack_token");
    window.location.href = "/login.html";
  }
});