// tasks.js
const apiBase = "http://localhost:9090/api";

const userId = localStorage.getItem("userId");
const userEmail = localStorage.getItem("userEmail") || "";
document.getElementById("userEmailDisplay").textContent = userEmail ? `Signed in: ${userEmail}` : "";

if (!userId) {
  alert("No user signed in. Redirecting to login.");
  window.location.href = "index.html";
}

const taskListEl = document.getElementById("taskList");
const taskInput = document.getElementById("taskInput");
const addBtn = document.getElementById("addBtn");
const searchInput = document.getElementById("searchInput");
const filterSelect = document.getElementById("filterSelect");
const logoutBtn = document.getElementById("logoutBtn");
const darkModeToggle = document.getElementById("darkModeToggle");

let tasks = [];

// helpers
function sanitize(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
function saveLocalTasks() {
  localStorage.setItem(`tasks_${userId}`, JSON.stringify(tasks));
}
function loadLocalTasks() {
  const raw = localStorage.getItem(`tasks_${userId}`);
  return raw ? JSON.parse(raw) : [];
}

// render
function render() {
  const q = searchInput.value.toLowerCase();
  const filter = filterSelect.value;
  // sort: pending top, completed bottom; createdAt desc within groups
  const displayed = tasks
    .filter(t => t.title.toLowerCase().includes(q))
    .filter(t => filter === 'all' ? true : (filter === 'completed' ? t.completed : !t.completed))
    .sort((a,b) => (a.completed === b.completed) ? new Date(b.createdAt) - new Date(a.createdAt) : (a.completed ? 1 : -1));

  taskListEl.innerHTML = "";
  displayed.forEach(t => {
    const li = document.createElement("li");
    li.className = "task-item";
    li.innerHTML = `
      <input type="checkbox" class="toggle" ${t.completed ? 'checked' : ''} data-id="${t.id}"/>
      <span class="title ${t.completed ? 'done' : ''}">${sanitize(t.title)}</span>
      <small class="meta"> ${new Date(t.createdAt).toLocaleString()}</small>
      <button class="edit" data-id="${t.id}">Edit</button>
      <button class="delete" data-id="${t.id}">Delete</button>
    `;
    taskListEl.appendChild(li);
  });
}

// fetch tasks from backend, fallback to local
async function loadTasks() {
  try {
    const res = await fetch(`${apiBase}/tasks?userId=${userId}`);
    if (res.ok) {
      tasks = await res.json();
      saveLocalTasks();
    } else {
      tasks = loadLocalTasks();
    }
  } catch (err) {
    console.warn("Backend unreachable, using local tasks.", err);
    tasks = loadLocalTasks();
  }
  render();
}

async function addTask() {
  const title = taskInput.value.trim();
  if (!title) return alert("Enter a task title");
  const newTask = { title, completed: false };
  try {
    const res = await fetch(`${apiBase}/tasks?userId=${userId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newTask),
    });
    if (res.ok) {
      const saved = await res.json();
      tasks.push(saved);
    } else {
      // fallback to local-only
      newTask.id = Date.now();
      newTask.createdAt = new Date();
      tasks.push(newTask);
    }
  } catch (err) {
    newTask.id = Date.now();
    newTask.createdAt = new Date();
    tasks.push(newTask);
  }
  taskInput.value = "";
  saveLocalTasks();
  render();
}

async function updateTaskToggle(id, completed) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  const patch = { ...t, completed };
  try {
    const res = await fetch(`${apiBase}/tasks/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const updated = await res.json();
      Object.assign(t, updated);
    } else {
      t.completed = completed;
    }
  } catch (err) {
    t.completed = completed;
  }
  saveLocalTasks();
  render();
}

async function deleteTask(id) {
  if (!confirm("Delete this task?")) return;
  try {
    await fetch(`${apiBase}/tasks/${id}`, { method: "DELETE" });
    tasks = tasks.filter(t => t.id !== id);
  } catch (err) {
    tasks = tasks.filter(t => t.id !== id);
  }
  saveLocalTasks();
  render();
}

function editTaskInline(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  const newTitle = prompt("Edit task title", t.title);
  if (newTitle === null) return;
  t.title = newTitle.trim();
  // call update
  (async () => {
    try {
      const res = await fetch(`${apiBase}/tasks/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(t),
      });
      if (res.ok) {
        const updated = await res.json();
        Object.assign(t, updated);
      }
    } catch (err) {
      console.warn("Could not persist edit to backend.", err);
    }
    saveLocalTasks();
    render();
  })();
}

// event delegation
taskListEl.addEventListener("click", (e) => {
  const id = e.target.dataset.id && Number(e.target.dataset.id);
  if (e.target.classList.contains("delete")) deleteTask(id);
  if (e.target.classList.contains("edit")) editTaskInline(id);
  if (e.target.classList.contains("toggle")) {
    const checked = e.target.checked;
    updateTaskToggle(id, checked);
  }
});

addBtn.addEventListener("click", addTask);
searchInput.addEventListener("input", render);
filterSelect.addEventListener("change", render);
logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("userId");
  localStorage.removeItem("userEmail");
  window.location.href = "index.html";
});

// dark mode
darkModeToggle.addEventListener("click", () => {
  document.body.classList.toggle("dark");
});

// initial load
loadTasks();
