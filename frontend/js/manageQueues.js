document.addEventListener("DOMContentLoaded", () => {
  console.log("manageQueues.js loaded");
  const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");
  const user = JSON.parse(localStorage.getItem("qtrack_user") || sessionStorage.getItem("qtrack_user"));


  if (!token || !user || user.role !== "admin") {
    window.location.href = "login.html";
    return;
  }

  const queueTableBody = document.getElementById("queueTableBody");
  const createQueueBtn = document.getElementById("createQueueBtn");
  const createModal = document.getElementById("createQueueModal");
  const editModal = document.getElementById("editQueueModal");
  const createForm = document.getElementById("createQueueForm");
  const editForm = document.getElementById("editQueueForm");

  const closeModals = () => {
    createModal.style.display = "none";
    editModal.style.display = "none";
    createForm.reset();
    editForm.reset();
  };

  window.onclick = function (event) {
    if (event.target === createModal || event.target === editModal) {
      closeModals();
    }
  };

  document.querySelectorAll(".modal .close").forEach(btn => {
    btn.addEventListener("click", closeModals);
  });

  createQueueBtn.addEventListener("click", () => {
    createModal.style.display = "block";
  });

  // Show/hide test report fields based on checkbox
//const requireTestReportsCheckbox = document.getElementById("requireTestReports");
//const testReportFields = document.getElementById("testReportFields");

//requireTestReportsCheckbox.addEventListener("change", function() {
  //testReportFields.style.display = this.checked ? "block" : "none";
//});

// Same for edit modal
//const editRequireTestReportsCheckbox = document.getElementById("editRequireTestReports");
//const editTestReportFields = document.getElementById("editTestReportFields");

//editRequireTestReportsCheckbox.addEventListener("change", function() {
  //editTestReportFields.style.display = this.checked ? "block" : "none";
//});

  // Load all queues
  async function loadQueues() {
    queueTableBody.innerHTML = "<tr><td colspan='6'>Loading...</td></tr>";
    try {
      const res = await fetch("/api/queues", {
  headers: { Authorization: `Bearer ${token}` }
});

const result = await res.json();
if (!res.ok) throw new Error(result.error || "Failed to load queues");

const queues = result.data;
queueTableBody.innerHTML = "";

if (queues.length === 0) {
  queueTableBody.innerHTML = "<tr><td colspan='6'>No queues found.</td></tr>";
  return;
}

queues.forEach(queue => {
  const row = document.createElement("tr");
  row.innerHTML = `
    <td>${queue.name}</td>
    <td>${queue.prefix || "-"}</td>
    <td>${queue.maxDailyTokens}</td>
    <td>${queue.address || "-"}</td>
    <td>${queue.status}</td>
    <td>
      <button class="edit-btn" data-id="${queue._id}">Edit</button>
      <button class="delete-btn" data-id="${queue._id}">Delete</button>
    </td>
  `;
  queueTableBody.appendChild(row);
});

    } catch (err) {
      console.error(err);
      queueTableBody.innerHTML = `<tr><td colspan='6'>${err.message}</td></tr>`;
    }
  }

  loadQueues();

  // Create Queue
createForm.addEventListener("submit", async e => {
  e.preventDefault();

  // ✅ Retrieve the token
  const token = localStorage.getItem("qtrack_token") || sessionStorage.getItem("qtrack_token");

  // ✅ Safety check
  if (!token) {
    alert("You must be logged in as an admin to create a queue.");
    return;
  }

  const formData = {
    name: createForm.name.value.trim(),
    maxDailyTokens: parseInt(createForm.limit.value),
    prefix: createForm.prefix.value.trim() || null,
    address: createForm.address.value.trim() || null
  };

  try {
    const res = await fetch("/api/queues", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}` // ✅ Now defined
      },
      body: JSON.stringify(formData)
    });

    const result = await res.json();
    if (res.ok && result.success) {
      alert("✅ Queue created successfully.");
      closeModals();
      loadQueues();
    } else {
      alert(result.message || "❌ Failed to create queue.");
    }
  } catch (err) {
    console.error("❌ Error creating queue:", err);
    alert("Server error. Please try again.");
  }
});

  // Load queue into edit form
  queueTableBody.addEventListener("click", async e => {
  if (e.target.classList.contains("edit-btn")) {
    const id = e.target.dataset.id;
    try {
      const res = await fetch(`/api/queues/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.message || "Failed to load queue");
      }

      // ✅ Make sure result.data exists and has expected fields
      const queue = result.data;

      editForm.queueId.value = queue._id;
      editForm.name.value = queue.name;
      editForm.limit.value = queue.maxDailyTokens || queue.limit || 0;
      editForm.prefix.value = queue.prefix || "";
      editForm.address.value = queue.address || "";

      editModal.style.display = "block";
    } catch (err) {
      console.error("Edit queue load error:", err);
      alert("Failed to load queue details.");
    }
  }
});


  // Submit edit queue
  editForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = editForm.queueId.value;

  const updatedQueue = {
    name: editForm.name.value.trim(),
    maxDailyTokens: parseInt(editForm.limit.value),
    prefix: editForm.prefix.value.trim() || null,
    address: editForm.address.value.trim() || null,
  };

  try {
    const res = await fetch(`/api/queues/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updatedQueue),
    });

    const result = await res.json();
    if (res.ok) {
      alert("Queue updated.");
      closeModals();
      loadQueues();
    } else {
      alert(result.error || "Update failed.");
    }
  } catch (err) {
    console.error(err);
    alert("Server error.");
  }
});


  // Delete queue
  queueTableBody.addEventListener("click", async e => {
    if (e.target.classList.contains("delete-btn")) {
      const id = e.target.dataset.id;
      if (confirm("Are you sure you want to delete this queue?")) {
        try {
          const res = await fetch(`/api/queues/${id}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` }
          });

          const result = await res.json();
          if (res.ok) {
            alert("Queue deleted.");
            loadQueues();
          } else {
            alert(result.message || "Delete failed.");
          }
        } catch (err) {
          console.error(err);
          alert("Server error.");
        }
      }
    }
  });
});
