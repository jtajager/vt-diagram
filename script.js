const scenes = {
    lift: {
        title: "Lift omhoog",
        description: "De lift versnelt 10 seconden, gaat 35 seconden met constante snelheid omhoog en remt daarna in 10 seconden af.",
        caption: "Vanaf de start toont elke 5 seconden een rode lijn de onderzijde van de lift, met een open rondje in het diagram. Tijdens het versnellen en afremmen verschijnen daartussen extra dunne lijnen, met rode stippen in het diagram.",
        direction: "Omhoog ↑",
        duration: 55,
        chartMaxSpeed: 12,
        chartMaxTime: 60,
        speedTick: 2,
        unit: "m/s",
        timeTick: 10,
        distance: 450,
        velocityAt(time) {
            if (time <= 10) return time;
            if (time <= 45) return 10;
            return 55 - time;
        },
        distanceAt(time) {
            if (time <= 10) return 0.5 * time * time;
            if (time <= 45) return 50 + 10 * (time - 10);
            const brakingTime = time - 45;
            return 400 + 10 * brakingTime - 0.5 * brakingTime * brakingTime;
        },
        explanationAt(time) {
            if (time < 10) {
                return ["0–10 s · Versnellen", "De snelheid neemt elke seconde evenveel toe: van 0 naar 10 m/s. De lijn loopt recht omhoog. Dit is een eenparige versnelling."];
            }
            if (time < 45) {
                return ["10–45 s · Constante snelheid", "De lift gaat 35 seconden met 10 m/s omhoog. De snelheid verandert niet; daarom is de lijn horizontaal."];
            }
            if (time < 55) {
                return ["45–55 s · Afremmen", "De snelheid neemt elke seconde evenveel af: van 10 naar 0 m/s. De lijn loopt recht omlaag. Dit is een eenparige vertraging."];
            }
            return ["55 s · Stilstand", "De lift is afgeremd tot 0 m/s en staat stil. In het diagram zie je achtereenvolgens een stijgende, een horizontale en een dalende lijn."];
        }
    },
    skier: {
        title: "Skiër op de helling",
        description: "De skiër versnelt eenparig van 0 naar 50 km/h in 5 seconden.",
        caption: "Vanaf de start tonen de rode stippen elke seconde de voorkant van de ski. De open rondjes in het diagram geven de bijbehorende snelheid. Na 5 seconden skiet de skiër verder uit beeld; het diagram stopt bij 5 seconden.",
        direction: "Omlaag ↘",
        duration: 5,
        chartMaxSpeed: 60,
        chartMaxTime: 5,
        speedTick: 10,
        unit: "km/h",
        timeTick: 1,
        distance: (50 / 3.6) * 5 / 2,
        velocityAt(time) {
            return 10 * time;
        },
        distanceAt(time) {
            return (10 / 3.6) * time * time / 2;
        },
        explanationAt(time) {
            if (time < 5) {
                return ["0–5 s · Versnellen", "De snelheid neemt elke seconde met 10 km/h toe: van 0 naar 50 km/h. De lijn loopt recht omhoog. Dit is een eenparige versnelling."];
            }
            return ["5 s · Einde van de scène", "Na 5 seconden is de snelheid 50 km/h. De rechte, stijgende lijn laat zien dat de snelheid gelijkmatig is toegenomen."];
        }
    }
};

const sceneSelect = document.querySelector("#scene");
const speedSelect = document.querySelector("#playback-speed");
const startButton = document.querySelector("#start-button");
const stepButton = document.querySelector("#step-button");
const backButton = document.querySelector("#back-button");
const resetButton = document.querySelector("#reset-button");
const status = document.querySelector("#chart-status");
const explanation = document.querySelector("#explanation-text");
const liftScene = document.querySelector("#lift-scene");
const liftTrail = document.querySelector("#lift-trail");
const skierScene = document.querySelector("#skier-scene");
const skiTrail = document.querySelector("#ski-trail");
const chartContainer = document.querySelector("#chart-container");
const visualGrid = document.querySelector("#visual-grid");
const controlBar = document.querySelector(".control-bar");
const numberFormat = new Intl.NumberFormat("nl-NL", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
});

let chart;
let elapsed = 0;
let skierExitTime = 0;
let running = false;
let hasStarted = false;
let frame = null;
let previousFrame = null;
let lastExplanation = "";
let playbackSpeed = 1;
let layoutUpdatePending = false;
let visibleSkiMarkers = -1;
let visibleLiftMarkers = -1;

const LIFT_MARKER_INTERVAL = 5;
const SKIER_EXIT_DURATION = 0.5;
const liftMarkerTimes = [
    0, 2.5, 5, 7.5, 10, 15, 20, 25, 30, 35, 40, 45, 47.5, 50, 52.5, 55
];

function liftOffset(time) {
    return -532 * scenes.lift.distanceAt(time) / scenes.lift.distance;
}

const liftMarkers = liftMarkerTimes.map((time) => {
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "line");
    const intermediate = time % LIFT_MARKER_INTERVAL !== 0;
    marker.setAttribute("class", intermediate ? "lift-trail-line lift-trail-line-small" : "lift-trail-line");
    marker.setAttribute("x1", intermediate ? "175" : "158");
    marker.setAttribute("x2", intermediate ? "225" : "242");
    marker.setAttribute("y1", 632 + liftOffset(time));
    marker.setAttribute("y2", 632 + liftOffset(time));
    liftTrail.append(marker);
    return marker;
});

function skierPosition(time) {
    const progress = scenes.skier.distanceAt(time) / scenes.skier.distance;
    return { x: 45 + 600 * progress, y: 86.25 + 150 * progress };
}

const skiMarkers = Array.from({ length: scenes.skier.duration + 1 }, (_, index) => {
    const position = skierPosition(index);
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    marker.setAttribute("class", "ski-trail-dot");
    marker.setAttribute("cx", position.x + 24);
    marker.setAttribute("cy", position.y + 6);
    marker.setAttribute("r", "5");
    skiTrail.append(marker);
    return marker;
});

function updateControlBarHeight() {
    document.documentElement.style.setProperty("--control-bar-height", `${Math.ceil(controlBar.getBoundingClientRect().height)}px`);
}

updateControlBarHeight();
new ResizeObserver(updateControlBarHeight).observe(controlBar);

function currentScene() {
    return scenes[sceneSelect.value];
}

function graphPoints(scene, time) {
    const points = [{ x: 0, y: 0 }];
    if (scene === scenes.lift && time >= 10) points.push({ x: 10, y: 10 });
    if (scene === scenes.lift && time >= 45) points.push({ x: 45, y: 10 });
    if (time > 0 && points[points.length - 1].x !== time) {
        points.push({ x: time, y: scene.velocityAt(time) });
    }
    return points;
}

function createChart() {
    return new Chart(document.querySelector("#velocity-chart"), {
        type: "line",
        plugins: [{
            id: "squareGrid",
            afterLayout(diagram) {
                const scene = currentScene();
                const gridRatio = (scene.chartMaxTime / scene.timeTick) / (scene.chartMaxSpeed / scene.speedTick);
                const padding = diagram.options.layout.padding;
                const availableWidth = diagram.chartArea.width + padding.right;
                const availableHeight = diagram.chartArea.height + padding.bottom;
                const right = Math.max(0, availableWidth - availableHeight * gridRatio);
                const bottom = Math.max(0, availableHeight - availableWidth / gridRatio);
                if (Math.abs(right - padding.right) < 0.25 && Math.abs(bottom - padding.bottom) < 0.25) return;

                padding.right = right;
                padding.bottom = bottom;
                if (!layoutUpdatePending) {
                    layoutUpdatePending = true;
                    requestAnimationFrame(() => {
                        layoutUpdatePending = false;
                        diagram.update("none");
                    });
                }
            }
        }],
        data: {
            datasets: [{
                data: [],
                borderColor: "#176b57",
                borderWidth: 4,
                order: 2,
                pointRadius: 0,
                tension: 0
            }, {
                data: [],
                showLine: false,
                backgroundColor: "#a85738",
                pointRadius: 5,
                order: 1
            }, {
                data: [],
                showLine: false,
                backgroundColor: "#d33b35",
                borderWidth: 0,
                pointRadius: 3,
                clip: false,
                order: 0
            }, {
                data: [],
                showLine: false,
                backgroundColor: "#fcfdfb",
                borderColor: "#d33b35",
                borderWidth: 1.5,
                pointRadius: 3,
                clip: false,
                order: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            parsing: false,
            layout: { padding: { right: 0, bottom: 0 } },
            plugins: {
                legend: { display: false },
                tooltip: { enabled: false }
            },
            scales: {
                x: {
                    type: "linear",
                    min: 0,
                    title: { display: true, text: "t (s)", color: "#172b3a" },
                    ticks: { color: "#687985", maxRotation: 0, autoSkip: false },
                    grid: { color: "#e6e9e3" }
                },
                y: {
                    min: 0,
                    title: { display: true, color: "#172b3a" },
                    ticks: { color: "#687985", autoSkip: false },
                    grid: { color: "#e6e9e3" }
                }
            }
        }
    });
}

function render() {
    const scene = currentScene();
    const speed = scene.velocityAt(elapsed);
    document.querySelector("#time-value").textContent = `${numberFormat.format(elapsed)} s`;
    document.querySelector("#velocity-value").textContent = `${numberFormat.format(speed)} ${scene.unit}`;
    const liftPosition = liftOffset(scene === scenes.lift ? elapsed : 0);
    document.querySelector("#lift-car").setAttribute("transform", `translate(0 ${liftPosition})`);
    document.querySelector("#lift-cable").setAttribute("d", `M200 24V${564 + liftPosition}`);
    const skier = skierPosition(scene === scenes.skier ? elapsed : 0);
    if (scene === scenes.skier) {
        skier.x += 240 * skierExitTime;
        skier.y += 60 * skierExitTime;
    }
    document.querySelector("#skier").setAttribute("transform", `translate(${skier.x} ${skier.y})`);
    const markerCount = scene === scenes.skier && hasStarted ? Math.floor(elapsed) + 1 : 0;
    if (markerCount !== visibleSkiMarkers) {
        skiMarkers.forEach((marker, index) => marker.toggleAttribute("hidden", index >= markerCount));
        visibleSkiMarkers = markerCount;
    }
    const liftMarkerCount = scene === scenes.lift && hasStarted ? liftMarkerTimes.filter((time) => time <= elapsed).length : 0;
    if (liftMarkerCount !== visibleLiftMarkers) {
        liftMarkers.forEach((marker, index) => marker.toggleAttribute("hidden", index >= liftMarkerCount));
        visibleLiftMarkers = liftMarkerCount;
    }

    const [heading, text] = scene.explanationAt(elapsed);
    if (heading !== lastExplanation) {
        explanation.replaceChildren();
        const title = document.createElement("h3");
        const paragraph = document.createElement("p");
        title.textContent = heading;
        paragraph.textContent = text;
        explanation.append(title, paragraph);
        lastExplanation = heading;
    }

    if (chart) {
        chart.data.datasets[0].data = graphPoints(scene, elapsed);
        chart.data.datasets[1].data = scene === scenes.lift ? [{ x: elapsed, y: speed }] : [];
        const times = scene === scenes.lift
            ? liftMarkerTimes.slice(0, liftMarkerCount)
            : Array.from({ length: markerCount }, (_, index) => index);
        const isIntermediate = (time) => scene === scenes.lift && time % LIFT_MARKER_INTERVAL !== 0;
        chart.data.datasets[2].data = times.filter(isIntermediate)
            .map((time) => ({ x: time, y: scene.velocityAt(time) }));
        chart.data.datasets[3].data = times.filter((time) => !isIntermediate(time))
            .map((time) => ({ x: time, y: scene.velocityAt(time) }));
        chart.options.scales.x.max = scene.chartMaxTime;
        chart.options.scales.x.ticks.stepSize = scene.timeTick;
        chart.options.scales.y.max = scene.chartMaxSpeed;
        chart.options.scales.y.ticks.stepSize = scene.speedTick;
        chart.options.scales.y.title.text = `v (${scene.unit})`;
        chart.update("none");
    }

    const finished = elapsed >= scene.duration &&
        (scene !== scenes.skier || skierExitTime >= SKIER_EXIT_DURATION);
    startButton.disabled = !chart || finished;
    stepButton.disabled = !chart || running || elapsed >= scene.duration;
    backButton.disabled = !chart || running || elapsed <= 0;
    startButton.textContent = running ? "❚❚ Pauze" : "▶ Start";
    if (finished) status.textContent = "De scène is afgelopen. Ga terug met Stap achteruit of kies Opnieuw.";
}

function pause() {
    running = false;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    previousFrame = null;
}

function advanceTime(seconds) {
    const scene = currentScene();
    const total = elapsed + (scene === scenes.skier ? skierExitTime : 0) + seconds;
    elapsed = Math.min(scene.duration, total);
    if (scene === scenes.skier) {
        skierExitTime = Math.min(SKIER_EXIT_DURATION, Math.max(0, total - scene.duration));
    }
}

function animationFinished() {
    const scene = currentScene();
    return elapsed >= scene.duration &&
        (scene !== scenes.skier || skierExitTime >= SKIER_EXIT_DURATION);
}

function animate(timestamp) {
    if (!running) return;
    if (previousFrame !== null) {
        advanceTime((timestamp - previousFrame) / 1000 * playbackSpeed);
    }
    previousFrame = timestamp;
    if (animationFinished()) pause();
    render();
    if (running) frame = requestAnimationFrame(animate);
}

function reset() {
    pause();
    elapsed = 0;
    skierExitTime = 0;
    hasStarted = false;
    lastExplanation = "";
    const scene = currentScene();
    document.querySelector("#scene-title").textContent = scene.title;
    document.querySelector("#scene-description").textContent = scene.description;
    document.querySelector("#scene-caption").textContent = scene.caption;
    document.querySelector("#direction-label").textContent = scene.direction;
    liftScene.toggleAttribute("hidden", scene !== scenes.lift);
    skierScene.toggleAttribute("hidden", scene !== scenes.skier);
    chartContainer.classList.toggle("skier-chart", scene === scenes.skier);
    visualGrid.classList.toggle("skier-layout", scene === scenes.skier);
    if (chart) {
        chart.options.layout.padding.right = 0;
        chart.options.layout.padding.bottom = 0;
    }
    status.textContent = chart
        ? "Druk op Start of ga stap voor stap vooruit."
        : "Het diagram kon niet worden geladen. Controleer je internetverbinding en laad de pagina opnieuw.";
    render();
}

if (typeof Chart === "undefined") {
    console.error("Chart.js is niet beschikbaar; het v-t-diagram kan niet worden geladen.");
} else {
    chart = createChart();
}

startButton.addEventListener("click", () => {
    if (running) {
        pause();
        status.textContent = "Gepauzeerd. Ga verder met Start of Stap vooruit.";
        render();
        return;
    }
    hasStarted = true;
    running = true;
    previousFrame = null;
    status.textContent = `De beweging wordt afgespeeld op ${playbackSpeed}× snelheid.`;
    render();
    frame = requestAnimationFrame(animate);
});

stepButton.addEventListener("click", () => {
    hasStarted = true;
    elapsed = Math.min(currentScene().duration, Math.floor(elapsed + 0.000001) + 1);
    status.textContent = "Stap vooruit: naar de volgende hele seconde.";
    if (currentScene() === scenes.skier && elapsed === scenes.skier.duration) {
        running = true;
        previousFrame = null;
        status.textContent = "De skiër skiet uit beeld; het diagram eindigt bij 5 seconden.";
        frame = requestAnimationFrame(animate);
    }
    render();
});

backButton.addEventListener("click", () => {
    skierExitTime = 0;
    elapsed = Math.max(0, Math.ceil(elapsed - 0.000001) - 1);
    status.textContent = "Stap achteruit: naar de vorige hele seconde.";
    render();
});

resetButton.addEventListener("click", reset);
sceneSelect.addEventListener("change", reset);
speedSelect.addEventListener("change", () => {
    if (running && previousFrame !== null) {
        const now = performance.now();
        advanceTime((now - previousFrame) / 1000 * playbackSpeed);
        previousFrame = now;
    }
    playbackSpeed = Number(speedSelect.value);
    if (animationFinished()) pause();
    if (running) status.textContent = `De beweging wordt afgespeeld op ${playbackSpeed}× snelheid.`;
    render();
});
reset();
