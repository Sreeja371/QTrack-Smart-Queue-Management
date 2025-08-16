// adminDashboard.js
document.addEventListener("DOMContentLoaded", () => {
  const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
  const user = JSON.parse(localStorage.getItem("qtrack_user") || sessionStorage.getItem("qtrack_user"));

  // ✅ Redirect if not logged in or not admin
  if (!token || !user || user.role !== "admin") {
    window.location.href = "login.html";
    return;
  }

  fetchDashboardStats(token);
});

async function fetchDashboardStats(token) {
  try {
    const res = await fetch("/api/queues", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("Error fetching queues:", res.status, errText);
      return;
    }

    const result = await res.json();

    if (!result.success || !Array.isArray(result.data)) {
      console.error("Invalid queue response:", result);
      return;
    }

    const queues = result.data;

    // ✅ Count active queues
    const activeQueues = queues.filter(q => q.status === "active").length;
    document.getElementById("activeQueues").textContent = activeQueues;

    // ✅ Count active users and tokens
    let activeUsers = 0;
    let activeTokens = 0;

    for (const queue of queues) {
    try {
      const statsRes = await fetch(`/api/queues/${queue._id}/stats`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const statsText = await statsRes.text(); // instead of .json() directly

      if (!statsRes.ok) {
        console.error(`Failed to fetch stats for ${queue.name}`, statsRes.status, statsText);
        continue;
      }

      const statsResult = JSON.parse(statsText);

      if (statsResult.success && statsResult.data) {
        activeUsers += statsResult.data.activeEntries || 0;
        activeTokens += statsResult.data.currentToken || 0;
      }
    } catch (err) {
    console.error("Stats error for queue:", queue.name, err);
    }
}


    document.getElementById("activeUsers").textContent = activeUsers;
    document.getElementById("activeTokens").textContent = activeTokens;
    document.getElementById("noShowsToday").textContent = "—";

  } catch (err) {
    console.error("Error loading dashboard stats:", err);
  }
}
