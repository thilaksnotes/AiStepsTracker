const API_URL = "https://script.google.com/macros/s/AKfycbw10r-WWFirFZ69Gdmty9j3uARwdEAGMXhBgwAxbKerfn_bn1t2jbPP4F_z6Pj10kL9/exec";

const DEFAULT_GOAL = 9000;
const ZEPP_FACTOR = 1.2;
const CYCLING_STEPS_PER_KM = 400;

let entries = [];
let chart;

// ---------------------------------------
// DATE HELPERS (local dates; no UTC shift)
// ---------------------------------------

function getDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function parseDateKey(dateStr) {
    const [year, month, day] = String(dateStr).substring(0, 10).split("-").map(Number);
    return new Date(year, month - 1, day);
}

function getReferenceDate() {
    const value = document.getElementById("date").value;
    return value ? parseDateKey(value) : new Date();
}

function addDays(date, days) {
    const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    result.setDate(result.getDate() + days);
    return result;
}

function formatDisplayDate(dateStr) {
    return parseDateKey(dateStr).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "2-digit"
    });
}

function formatShortDate(date) {
    return date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short"
    });
}

// ---------------------------------------
// INITIALIZATION
// ---------------------------------------

document.getElementById("date").value = getDateKey(new Date());

// ---------------------------------------
// CLOUD DATA
// ---------------------------------------

async function loadCloudData() {
    showLoading("Loading step history...");

    const maxRetries = 3;
    let lastError;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);

        try {
            const response = await fetch(API_URL, {
                method: "GET",
                cache: "no-store",
                signal: controller.signal
            });

            if (!response.ok) {
                throw new Error(`HTTP Error: ${response.status}`);
            }

            const data = await response.json();
            if (!Array.isArray(data)) {
                throw new Error("Invalid response format");
            }

            entries = data
                .filter(e => e && e.date)
                .map(e => ({
                    date: String(e.date).substring(0, 10),
                    samsung: Number(e.samsung) || 0,
                    zepp: Number(e.zepp) || 0,
                    cyclingDistance: Number(e.cyclingDistance) || 0,
                    cyclingSteps: Number(e.cyclingSteps) || 0,
                    goal: Number(e.goal) || DEFAULT_GOAL,
                    total: Number(e.total) || 0
                }))
                .sort((a, b) => a.date.localeCompare(b.date));

            renderDashboard();
            loadDateData();
            hideLoading();
            return true;

        } catch (err) {
            lastError = err;
            console.error(`Cloud loading attempt ${attempt} failed:`, err);

            if (attempt < maxRetries) {
                showLoading(`Connection slow. Retrying (${attempt + 1}/${maxRetries})...`);
                await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
            }
        } finally {
            clearTimeout(timeoutId);
        }
    }

    hideLoading();
    console.error("All cloud loading attempts failed:", lastError);
    alert("Unable to load cloud data. Please check your internet connection and try again.");
    return false;
}

// ---------------------------------------
// SOURCE CONVERSIONS
// ---------------------------------------

function getAdjustedZeppSteps(rawZepp) {
    return Math.round(Number(rawZepp || 0) * ZEPP_FACTOR);
}

function getCyclingSteps(distance) {
    return Math.round(Number(distance || 0) * CYCLING_STEPS_PER_KM);
}

// ---------------------------------------
// SAVE ENTRY
// ---------------------------------------

async function saveEntry() {
    const date = document.getElementById("date").value;
    if (!date) {
        alert("Please select a date.");
        return;
    }

    const samsung = Number(document.getElementById("samsungSteps").value || 0);
    const rawZepp = Number(document.getElementById("zeppSteps").value || 0);
    const zepp = getAdjustedZeppSteps(rawZepp);
    const distance = Number(document.getElementById("cyclingDistance").value || 0);
    const cyclingSteps = getCyclingSteps(distance);
    const goal = Number(document.getElementById("goal").value || DEFAULT_GOAL);
    const total = samsung + zepp + cyclingSteps;

    const entry = {
        date,
        samsung,
        zepp,
        cyclingDistance: distance,
        cyclingSteps,
        goal,
        total
    };

    showLoading("Saving to Google Sheets...");

    try {
        console.log("Saving Entry:", entry);

        await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(entry)
        });

        const refreshed = await loadCloudData();
        if (refreshed) {
            alert("Saved to Google Sheets successfully!");
        }
    } catch (err) {
        console.error(err);
        hideLoading();
        alert("Save failed. Please check your internet connection.");
    }
}

// ---------------------------------------
// LIVE PROGRESS
// ---------------------------------------

function updateLiveProgress() {
    const samsung = Number(document.getElementById("samsungSteps").value || 0);
    const rawZepp = Number(document.getElementById("zeppSteps").value || 0);
    const zepp = getAdjustedZeppSteps(rawZepp);
    document.getElementById("adjustedZeppSteps").value = zepp;

    const distance = Number(document.getElementById("cyclingDistance").value || 0);
    const cyclingSteps = getCyclingSteps(distance);
    document.getElementById("cyclingSteps").value = cyclingSteps;

    const goal = Number(document.getElementById("goal").value || DEFAULT_GOAL);
    const total = samsung + zepp + cyclingSteps;

    document.getElementById("todayTotal").innerText = total.toLocaleString();

    const progress = goal > 0 ? Math.min((total / goal) * 100, 100) : 0;
    const progressBar = document.getElementById("progressBar");
    progressBar.style.width = progress + "%";
    progressBar.innerText = Math.round(progress) + "%";
}

// ---------------------------------------
// LOAD SELECTED DATE INTO FORM
// ---------------------------------------

function loadDateData() {
    const selectedDate = document.getElementById("date").value;
    const existing = entries.find(e => e.date === selectedDate);

    if (existing) {
        document.getElementById("samsungSteps").value = existing.samsung;
        document.getElementById("zeppSteps").value = Math.round(existing.zepp / ZEPP_FACTOR);
        document.getElementById("cyclingDistance").value = existing.cyclingDistance;
        document.getElementById("cyclingSteps").value = existing.cyclingSteps;
        document.getElementById("goal").value = existing.goal || DEFAULT_GOAL;
    } else {
        document.getElementById("samsungSteps").value = "";
        document.getElementById("zeppSteps").value = "";
        document.getElementById("cyclingDistance").value = "";
        document.getElementById("cyclingSteps").value = "";
        document.getElementById("goal").value = DEFAULT_GOAL;
    }

    updateLiveProgress();
}

// ---------------------------------------
// DASHBOARD
// ---------------------------------------

function renderDashboard() {
    renderChart();
    renderHeatmap();
    renderLeaderboard();
    updateInsights();
    updateStats();
}

function updateStats() {
    const referenceDate = getReferenceDate();
    const referenceKey = getDateKey(referenceDate);
    const selectedMonth = referenceKey.substring(0, 7);

    let monthly = 0;
    entries.forEach(e => {
        if (e.date.startsWith(selectedMonth) && e.date <= referenceKey) {
            monthly += e.total;
        }
    });

    document.getElementById("monthlyTotal").innerText = monthly.toLocaleString();

    const best = entries.length ? Math.max(...entries.map(e => e.total)) : 0;
    document.getElementById("bestDay").innerText = best.toLocaleString();

    renderPeriodBreakdowns(referenceDate);
    renderAdditionalStats(referenceDate);

    calculateStreak();
    calculateWeeklyAverages();
}

// ---------------------------------------
// ---------------------------------------
// MONTHLY AND WEEKLY PERIOD BREAKDOWNS
// ---------------------------------------

function renderPeriodBreakdowns(referenceDate) {
    const referenceKey = getDateKey(referenceDate);
    const monthContainer = document.getElementById("monthlyBreakdown");
    const weekContainer = document.getElementById("weeklyBreakdown");

    monthContainer.innerHTML = "";
    weekContainer.innerHTML = "";

    // Six calendar months, newest first. Older months include the full month;
    // the selected month is counted only through the selected date.
    for (let offset = 0; offset < 6; offset++) {
        const monthStart = new Date(
            referenceDate.getFullYear(),
            referenceDate.getMonth() - offset,
            1
        );
        const monthKey = `${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, "0")}`;
        const monthEnd = offset === 0
            ? referenceKey
            : getDateKey(new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0));
        const total = entries.reduce((sum, e) =>
            e.date.startsWith(monthKey) && e.date <= monthEnd ? sum + e.total : sum, 0);

        monthContainer.insertAdjacentHTML("beforeend", `
            <div class="stat-box">
                <div class="stat-title">${monthStart.toLocaleDateString("en-US", { month: "short", year: "numeric" })}</div>
                <div class="stat-value">${total.toLocaleString()}</div>
                <div class="stat-note">Total steps</div>
            </div>
        `);
    }

    // Six Sunday–Saturday weeks, newest first.
    const currentSunday = addDays(referenceDate, -referenceDate.getDay());
    for (let offset = 0; offset < 6; offset++) {
        const weekStart = addDays(currentSunday, -7 * offset);
        const weekEnd = offset === 0 ? referenceDate : addDays(weekStart, 6);
        const startKey = getDateKey(weekStart);
        const endKey = getDateKey(weekEnd);
        const total = entries.reduce((sum, e) =>
            e.date >= startKey && e.date <= endKey ? sum + e.total : sum, 0);

        // Show the full Sunday–Saturday range on every tile so the week
        // boundary is explicit. The current week's total is counted only
        // through the selected date; previous weeks include all seven days.
        const weekSaturday = addDays(weekStart, 6);
        const weekLabel = `${weekStart.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" })} – ${weekSaturday.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" })}`;
        const note = offset === 0
            ? `Current week · through ${formatShortDate(referenceDate)}`
            : "Sunday–Saturday · Total steps";
        weekContainer.insertAdjacentHTML("beforeend", `
            <div class="stat-box">
                <div class="stat-title">${weekLabel}</div>
                <div class="stat-value">${total.toLocaleString()}</div>
                <div class="stat-note">${note}</div>
            </div>
        `);
    }
}

// ---------------------------------------
// ADDITIONAL ACTIVITY STATS AND RECORDS
// ---------------------------------------

function renderAdditionalStats(referenceDate) {
    const referenceKey = getDateKey(referenceDate);
    const monthKey = referenceKey.substring(0, 7);
    const thirtyDayStart = getDateKey(addDays(referenceDate, -29));
    const recentEntries = entries.filter(e => e.date >= thirtyDayStart && e.date <= referenceKey);

    const achievedDays = recentEntries.filter(e => e.total >= e.goal).length;
    const goalRate = recentEntries.length
        ? Math.round((achievedDays / recentEntries.length) * 100)
        : 0;

    document.getElementById("goalAchievementRate").innerText =
        recentEntries.length ? `${goalRate}%` : "—";
    document.getElementById("goalAchievementNote").innerText =
        `${achievedDays} of ${recentEntries.length} recorded days`;

    const thirtyDayTotal = recentEntries.reduce((sum, e) => sum + e.total, 0);
    document.getElementById("thirtyDayAverage").innerText =
        Math.round(thirtyDayTotal / 30).toLocaleString();

    const monthlyDistance = entries
        .filter(e => e.date.startsWith(monthKey) && e.date <= referenceKey)
        .reduce((sum, e) => sum + e.cyclingDistance, 0);
    document.getElementById("monthlyCyclingDistance").innerText =
        `${monthlyDistance.toFixed(1)} km`;

    const weekdayStats = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }));
    entries.filter(e => e.date <= referenceKey).forEach(e => {
        const weekday = parseDateKey(e.date).getDay();
        weekdayStats[weekday].total += e.total;
        weekdayStats[weekday].count++;
    });
    const activeWeekday = weekdayStats
        .map((stat, day) => ({ ...stat, day }))
        .filter(stat => stat.count > 0)
        .sort((a, b) => (b.total / b.count) - (a.total / a.count))[0];

    document.getElementById("mostActiveWeekday").innerText = activeWeekday
        ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][activeWeekday.day]
        : "—";
    document.getElementById("mostActiveWeekdayNote").innerText = activeWeekday
        ? `${Math.round(activeWeekday.total / activeWeekday.count).toLocaleString()} avg steps`
        : "No recorded activity";

    // Personal record: best walking-only day, excluding cycling steps.
    const bestWalking = entries
        .filter(e => e.date <= referenceKey)
        .map(e => ({ ...e, walking: e.samsung + e.zepp }))
        .sort((a, b) => b.walking - a.walking)[0];

    document.getElementById("bestWalkingDay").innerText =
        bestWalking ? bestWalking.walking.toLocaleString() : "—";
    document.getElementById("bestWalkingDayNote").innerText =
        bestWalking ? formatDisplayDate(bestWalking.date) : "Samsung + Zepp steps";

    // Longest consecutive calendar-day goal-achievement streak.
    const byDate = new Map(entries.filter(e => e.date <= referenceKey).map(e => [e.date, e]));
    const dates = [...byDate.keys()].sort();
    let longestStreak = 0;
    let runningStreak = 0;
    let previousDate = null;
    dates.forEach(dateKey => {
        const entry = byDate.get(dateKey);
        const isNextDay = previousDate && getDateKey(addDays(parseDateKey(previousDate), 1)) === dateKey;
        if (entry.total >= entry.goal) {
            runningStreak = isNextDay ? runningStreak + 1 : 1;
            longestStreak = Math.max(longestStreak, runningStreak);
        } else {
            runningStreak = 0;
        }
        previousDate = dateKey;
    });
    document.getElementById("longestGoalStreak").innerText = `${longestStreak} days`;

    // Highest complete or partial Sunday–Saturday week in the recorded history.
    const weeklyTotals = new Map();
    entries.filter(e => e.date <= referenceKey).forEach(e => {
        const date = parseDateKey(e.date);
        const sunday = addDays(date, -date.getDay());
        const saturday = addDays(sunday, 6);
        if (getDateKey(saturday) > referenceKey) return;
        const sundayKey = getDateKey(sunday);
        weeklyTotals.set(sundayKey, (weeklyTotals.get(sundayKey) || 0) + e.total);
    });
    const bestWeek = [...weeklyTotals.entries()].sort((a, b) => b[1] - a[1])[0];
    document.getElementById("highestWeeklyTotal").innerText =
        bestWeek ? bestWeek[1].toLocaleString() : "—";
    document.getElementById("highestWeeklyTotalNote").innerText =
        bestWeek ? `Week of ${formatShortDate(parseDateKey(bestWeek[0]))}` : "Sunday–Saturday";
}

// WEEKLY AVERAGES (Sunday–Saturday)
// ---------------------------------------

function calculateWeeklyAverages() {
    const referenceDate = getReferenceDate();
    const day = referenceDate.getDay();

    const currentSunday = addDays(referenceDate, -day);
    const currentSundayKey = getDateKey(currentSunday);
    const referenceKey = getDateKey(referenceDate);

    const previousSunday = addDays(currentSunday, -7);
    const previousSundayKey = getDateKey(previousSunday);
    const previousSaturdayKey = getDateKey(addDays(previousSunday, 6));

    let currentTotal = 0;
    let previousTotal = 0;

    entries.forEach(e => {
        if (e.date >= currentSundayKey && e.date <= referenceKey) {
            currentTotal += e.total;
        }
        if (e.date >= previousSundayKey && e.date <= previousSaturdayKey) {
            previousTotal += e.total;
        }
    });

    const currentAverage = Math.round(currentTotal / (day + 1));
    const previousAverage = Math.round(previousTotal / 7);

    document.getElementById("currentWeekAvg").innerText =
        currentAverage.toLocaleString();
    document.getElementById("previousWeekAvg").innerText =
        previousAverage.toLocaleString();
}

// ---------------------------------------
// STREAK
// ---------------------------------------

function calculateStreak() {
    let streak = 0;
    const referenceKey = getDateKey(getReferenceDate());

    const sorted = [...entries]
        .filter(e => e.date <= referenceKey)
        .sort((a, b) => b.date.localeCompare(a.date));

    for (const entry of sorted) {
        if (entry.total >= entry.goal) {
            streak++;
        } else {
            break;
        }
    }

    document.getElementById("streakValue").innerText = streak;
}

// ---------------------------------------
// INSIGHTS
// ---------------------------------------

function updateInsights() {
    const selectedDate = document.getElementById("date").value;
    const selectedEntry = entries.find(e => e.date === selectedDate);
    const insightElement = document.getElementById("aiInsights");

    if (!selectedEntry) {
        insightElement.innerText = "Enter your steps to start tracking insights.";
        return;
    }

    const average = entries.length
        ? Math.round(entries.reduce((sum, e) => sum + e.total, 0) / entries.length)
        : 0;

    if (selectedEntry.total > average) {
        insightElement.innerText =
            `🔥 Excellent! You are above your historical average of ${average.toLocaleString()} steps.`;
    } else {
        insightElement.innerText =
            `📈 You are below your historical average of ${average.toLocaleString()} steps.`;
    }
}

// ---------------------------------------
// LOADING OVERLAY
// ---------------------------------------

function showLoading(text) {
    document.getElementById("loadingText").innerText = text;
    document.getElementById("loadingOverlay").classList.remove("hidden");
}

function hideLoading() {
    document.getElementById("loadingOverlay").classList.add("hidden");
}

// ---------------------------------------
// LEADERBOARD (exclude cycling days)
// ---------------------------------------

function renderLeaderboard() {
    const tbody = document.querySelector("#leaderboardTable tbody");
    tbody.innerHTML = "";

    const sorted = [...entries]
        .filter(e => Number(e.cyclingSteps || 0) === 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10);

    sorted.forEach((e, index) => {
        tbody.innerHTML += `
            <tr>
                <td>#${index + 1}</td>
                <td>${formatDisplayDate(e.date)}</td>
                <td>${e.total.toLocaleString()}</td>
            </tr>
        `;
    });
}

// ---------------------------------------
// CALENDAR HEATMAP (last six calendar weeks)
// ---------------------------------------

function renderHeatmap() {
    const heatmap = document.getElementById("heatmap");
    heatmap.innerHTML = "";

    const referenceDate = getReferenceDate();
    const currentSunday = addDays(referenceDate, -referenceDate.getDay());
    const startDate = addDays(currentSunday, -35); // 5 weeks before current week
    const referenceKey = getDateKey(referenceDate);

    const stepsByDate = new Map(
        entries.map(e => [e.date, e.total])
    );

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < 42; i++) {
        const date = addDays(startDate, i);
        const dateKey = getDateKey(date);
        const isFuture = dateKey > referenceKey;
        const steps = stepsByDate.get(dateKey) || 0;

        const cell = document.createElement("div");
        cell.className = "heat-day";

        if (isFuture) {
            cell.classList.add("heat-day-future");
            cell.title = `${formatShortDate(date)} · Future`;
        } else {
            const intensity = steps > 0 ? Math.max(0.12, Math.min(steps / 15000, 1)) : 0;
            cell.style.background = steps > 0
                ? `rgba(16,185,129,${intensity})`
                : "rgba(148,163,184,0.14)";
            cell.title = `${formatShortDate(date)} · ${steps.toLocaleString()} steps`;
        }

        fragment.appendChild(cell);
    }

    heatmap.appendChild(fragment);

    const rangeLabel = document.getElementById("heatmapRange");
    if (rangeLabel) {
        rangeLabel.innerText =
            `${formatShortDate(startDate)} – ${formatShortDate(addDays(currentSunday, 6))}`;
    }
}

// ---------------------------------------
// CHART
// ---------------------------------------

function renderChart() {
    const ctx = document.getElementById("stepsChart");
    if (!ctx) return;

    const referenceDate = getReferenceDate();
    const month = getDateKey(referenceDate).substring(0, 7);

    const monthEntries = entries.filter(e => e.date.startsWith(month));

    if (chart) chart.destroy();

    chart = new Chart(ctx, {
        type: "line",
        data: {
            labels: monthEntries.map(e => formatDisplayDate(e.date)),
            datasets: [{
                label: "Daily Steps",
                data: monthEntries.map(e => e.total),
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true
        }
    });
}

// ---------------------------------------
// EVENT LISTENERS
// ---------------------------------------

document.getElementById("samsungSteps").addEventListener("input", updateLiveProgress);
document.getElementById("zeppSteps").addEventListener("input", updateLiveProgress);
document.getElementById("goal").addEventListener("input", updateLiveProgress);
document.getElementById("cyclingDistance").addEventListener("input", updateLiveProgress);

document.getElementById("date").addEventListener("change", () => {
    loadDateData();
    renderDashboard();
});

// ---------------------------------------
// START
// ---------------------------------------

loadCloudData();
