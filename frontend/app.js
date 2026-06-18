const state = {
  courses: [],
  registrations: [],
  summary: {}
};

const courseSelect = document.querySelector("#courseSelect");
const registrationForm = document.querySelector("#registrationForm");
const formMessage = document.querySelector("#formMessage");
const summaryCards = document.querySelector("#summaryCards");
const courseGrid = document.querySelector("#courseGrid");
const registrationRows = document.querySelector("#registrationRows");
const lastUpdated = document.querySelector("#lastUpdated");

const summaryLabels = [
  ["total", "报名总数"],
  ["pending", "待审批"],
  ["approved", "已通过"],
  ["rejected", "已驳回"],
  ["waitlisted", "候补"]
];

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "请求失败");
  }
  return payload;
}

async function loadOverview() {
  const data = await requestJson("/api/overview");
  setState(data);
}

function setState(data) {
  state.courses = data.courses || [];
  state.registrations = data.registrations || [];
  state.summary = data.summary || {};
  render();
}

function render() {
  renderCourses();
  renderSummary();
  renderRows();
  lastUpdated.textContent = `最近刷新 ${new Date().toLocaleTimeString("zh-CN", { hour12: false })}`;
}

function renderCourses() {
  courseSelect.innerHTML = state.courses
    .map(course => `<option value="${escapeHtml(course.id)}">${escapeHtml(course.title)}，剩余 ${course.remaining}/${course.capacity}</option>`)
    .join("");

  courseGrid.innerHTML = state.courses
    .map(course => {
      const ratio = course.capacity ? Math.min((course.approved / course.capacity) * 100, 100) : 0;
      return `
        <article class="course-card">
          <div>
            <h3>${escapeHtml(course.title)}</h3>
            <p>${escapeHtml(course.date)}</p>
          </div>
          <p>${escapeHtml(course.description)}</p>
          <div class="quota">
            <span>已通过 ${course.approved}/${course.capacity}</span>
            <span>待审批 ${course.pending}</span>
          </div>
          <div class="bar"><span style="width:${ratio}%"></span></div>
        </article>
      `;
    })
    .join("");
}

function renderSummary() {
  summaryCards.innerHTML = summaryLabels
    .map(([key, label]) => `
      <article class="metric-card">
        <strong>${Number(state.summary[key] || 0)}</strong>
        <span>${label}</span>
      </article>
    `)
    .join("");
}

function renderRows() {
  if (!state.registrations.length) {
    registrationRows.innerHTML = `<tr><td colspan="6">暂无报名记录</td></tr>`;
    return;
  }

  registrationRows.innerHTML = state.registrations
    .map(item => {
      const canReview = item.status === "pending";
      const canCancel = item.status === "approved" || item.status === "waitlisted";
      const canReset = item.status === "rejected";
      const canReject = item.status === "pending" || item.status === "approved";

      return `
      <tr>
        <td>
          <strong>${escapeHtml(item.name)}</strong><br />
          <span class="status-line">${escapeHtml(item.phone)}</span>
        </td>
        <td>${escapeHtml(item.courseTitle)}</td>
        <td>${escapeHtml(item.department)}</td>
        <td>
          <span class="tag ${escapeHtml(item.status)}">${escapeHtml(item.statusText)}</span>
          ${item.remark ? `<br /><span class="status-line">${escapeHtml(item.remark)}</span>` : ""}
        </td>
        <td class="reason-cell">${escapeHtml(item.reason)}</td>
        <td>
          <div class="actions">
            <button ${!canReview ? "disabled" : ""} data-action="approve" data-id="${escapeHtml(item.id)}">通过</button>
            <button class="reject-btn" ${!canReject ? "disabled" : ""} data-action="reject" data-id="${escapeHtml(item.id)}">驳回</button>
            <button class="reset-btn" ${!canReset ? "disabled" : ""} data-action="reset" data-id="${escapeHtml(item.id)}">重审</button>
            <button class="cancel-btn" ${!canCancel ? "disabled" : ""} data-action="cancel" data-id="${escapeHtml(item.id)}">撤销</button>
          </div>
        </td>
      </tr>
    `;
    })
    .join("");
}

registrationForm.addEventListener("submit", async event => {
  event.preventDefault();
  formMessage.textContent = "";
  const formData = new FormData(registrationForm);
  const payload = Object.fromEntries(formData.entries());

  try {
    const data = await requestJson("/api/registrations", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    registrationForm.reset();
    setState(data);
    formMessage.textContent = "报名已提交，等待审批。";
  } catch (error) {
    formMessage.textContent = error.message;
  }
});

registrationRows.addEventListener("click", async event => {
  const button = event.target.closest("button[data-action]");
  if (!button || button.disabled) return;
  const remarkByAction = {
    approve: "名额确认",
    reject: "不符合本期报名条件",
    reset: "退回重新审批",
    cancel: "管理员撤销"
  };

  try {
    const action = button.dataset.action;
    let url = `/api/registrations/${button.dataset.id}/review`;
    let method = "POST";

    if (action === "cancel") {
      url = `/api/registrations/${button.dataset.id}/cancel`;
      method = "POST";
    }

    const data = await requestJson(url, {
      method: method,
      body: JSON.stringify({
        action: action !== "cancel" ? action : undefined,
        remark: remarkByAction[action]
      })
    });
    setState(data);

    const successMessage = {
      approve: "操作成功",
      reject: "驳回成功，名额已释放",
      reset: "重审成功，记录已退回待审批",
      cancel: "撤销成功，名额已释放"
    };
    formMessage.textContent = successMessage[action] || "操作成功";
  } catch (error) {
    formMessage.textContent = error.message;
  }
});

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

loadOverview().catch(error => {
  formMessage.textContent = error.message;
  lastUpdated.textContent = "加载失败";
});

const queryPhone = document.querySelector("#queryPhone");
const queryBtn = document.querySelector("#queryBtn");
const queryResult = document.querySelector("#queryResult");

queryBtn.addEventListener("click", async () => {
  const phone = queryPhone.value.trim();
  if (!phone) {
    queryResult.innerHTML = '<p class="error">请输入联系方式</p>';
    return;
  }

  try {
    const data = await requestJson(`/api/query?phone=${encodeURIComponent(phone)}`);
    if (!data.registrations || data.registrations.length === 0) {
      queryResult.innerHTML = '<p class="info">未找到该联系方式的报名记录</p>';
      return;
    }

    queryResult.innerHTML = data.registrations.map(reg => {
      const statusClass = reg.status;
      const isPromoted = reg.canPromote ? '<span class="promotion-badge">✨ 刚晋升</span>' : '';
      return `
        <div class="query-card">
          <div class="query-header">
            <strong>${escapeHtml(reg.name)}</strong>
            <span class="tag ${statusClass}">${escapeHtml(reg.statusText)}</span>
            ${isPromoted}
          </div>
          <div class="query-body">
            <p><strong>课程：</strong>${escapeHtml(reg.courseTitle)} (${escapeHtml(reg.courseDate)})</p>
            <p><strong>部门：</strong>${escapeHtml(reg.department)}</p>
            <p><strong>报名原因：</strong>${escapeHtml(reg.reason)}</p>
            ${reg.remark ? `<p><strong>备注：</strong>${escapeHtml(reg.remark)}</p>` : ''}
            <p><strong>报名时间：</strong>${new Date(reg.createdAt).toLocaleString("zh-CN")}</p>
            ${reg.reviewedAt ? `<p><strong>处理时间：</strong>${new Date(reg.reviewedAt).toLocaleString("zh-CN")}</p>` : ''}
            ${reg.promotedAt ? `<p><strong>晋升时间：</strong>${new Date(reg.promotedAt).toLocaleString("zh-CN")}</p>` : ''}
          </div>
        </div>
      `;
    }).join("");
  } catch (error) {
    queryResult.innerHTML = `<p class="error">查询失败：${escapeHtml(error.message)}</p>`;
  }
});

queryPhone.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    queryBtn.click();
  }
});
