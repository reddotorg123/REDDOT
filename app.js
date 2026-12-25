// Interactive UI logic for REDDOT Website
document.addEventListener("DOMContentLoaded", () => {
  // 0. Bulletproof Entry Gate fallback (works even before/without 3D module)
  const entryGate = document.getElementById("entryGate");
  const entrySkipBtn = document.getElementById("entrySkipBtn");
  const entryPrompt = document.getElementById("entryPrompt");
  const entryStage = document.getElementById("entryKeycapStage");
  window._reddotDismissGate = () => {
    if (!entryGate || entryGate.classList.contains("is-leaving")) return;
    if (entryPrompt) entryPrompt.textContent = "INITIALIZING REDDOT // ACCESS GRANTED";
    entryGate.classList.add("is-leaving");
    document.body.classList.remove("gate-locked");
    setTimeout(() => entryGate.classList.add("is-hidden"), 460);
  };
  if (entrySkipBtn) {
    entrySkipBtn.addEventListener("click", () => {
      window._reddotDismissGate();
    });
  }
  if (entryStage) {
    entryStage.addEventListener("click", () => {
      if (!entryStage._stageActive) window._reddotDismissGate();
    });
  }
  window.addEventListener("keydown", (e) => {
    if (!entryGate || entryGate.classList.contains("is-hidden")) return;
    if ((e.key === "Enter" || e.key === " ") && (!entryStage || !entryStage._stageActive)) {
      e.preventDefault();
      window._reddotDismissGate();
    }
  });

  // 1. Mobile & Tablet Navigation Toggle
  const menuBtn = document.getElementById("mobileMenuBtn");
  const nav = document.querySelector(".main-nav");
  if (menuBtn && nav) {
    // Include CTA + Client Portal inside the mobile/tablet drawer
    const mobileActions = document.createElement("div");
    mobileActions.className = "mobile-nav-actions";
    mobileActions.innerHTML =
      '<a href="#contact" class="btn btn-dark">Consult Our Team &rarr;</a>' +
      '<button type="button" class="btn btn-outline" id="mobilePortalBtn">Client Portal</button>';
    nav.appendChild(mobileActions);

    const closeMenu = () => {
      nav.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
    };
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.addEventListener("click", () => {
      const isOpen = nav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", String(isOpen));
    });
    nav.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeMenu));
    const mobilePortalBtn = document.getElementById("mobilePortalBtn");
    if (mobilePortalBtn) {
      mobilePortalBtn.addEventListener("click", () => {
        closeMenu();
        openModal("portal");
      });
    }
  }

  // 2. Case Study Filter Tabs
  const filterBtns = document.querySelectorAll(".filter-btn");
  const caseCards = document.querySelectorAll(".case-card");
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const target = btn.dataset.filter;
      caseCards.forEach((card) => {
        const match = target === "all" || card.dataset.category === target;
        card.classList.toggle("hidden", !match);
      });
      window.dispatchEvent(new Event("resize"));
    });
  });

  // 3. Service Interest Pills in Contact Form
  const svcPills = document.querySelectorAll(".svc-pill");
  svcPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      pill.classList.toggle("active");
    });
  });

  // 4. Intake Form Submission
  const intakeForm = document.getElementById("intakeForm");
  const formStatus = document.getElementById("formStatus");
  if (intakeForm) {
    intakeForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("fName").value.trim();
      const email = document.getElementById("fEmail").value.trim();
      const activeSvcs = Array.from(document.querySelectorAll(".svc-pill.active"))
        .map((p) => p.dataset.svc)
        .join(", ") || "General Inquiry";

      formStatus.textContent = `Transmission queued for ${name} (${activeSvcs}) — Response < 12h to ${email}.`;
      formStatus.style.color = "#111111";
      intakeForm.reset();
    });
  }

  // 5. Detail Modal Data & Handlers
  const MODAL_DATA = {
    cyber: {
      eyebrow: "[ 01 // CYBERSECURITY ]",
      title: "24/7 Threat Defense & Penetration Testing",
      body: "Continuous SOC monitoring, red-team adversary emulation, and automated containment across cloud, on-prem, and hybrid enterprise perimeters.",
      specs: "SLA: < 15 min triage • Coverage: 24/7/365 • Standards: Zero-Trust, SOC2, ISO 27001"
    },
    hardware: {
      eyebrow: "[ 02 // HARDWARE LAB ]",
      title: "Embedded Device Auditing & PCB Security",
      body: "Physical JTAG/SWD probing, side-channel power analysis, flash extraction, and custom multilayer PCB layout verification before mass manufacturing.",
      specs: "Lab: Oscilloscope + Logic Analyzer • Scope: Firmware, Bootloader, RF/PCB, IoT"
    },
    apps: {
      eyebrow: "[ 03 // APPS & NETWORKS ]",
      title: "Secure Full-Stack & Zero-Trust Engineering",
      body: "End-to-end web, mobile, and native desktop software built with hardware-backed authentication, strict CSP, and micro-segmented cloud networking.",
      specs: "Stack: Web, iOS/Android, Desktop • Auth: FIDO2 / mTLS • Architecture: Zero-Trust"
    },
    soc: {
      eyebrow: "[ CORE SERVICE // SOC ]",
      title: "24/7 Security Operations Centre",
      body: "Real-time telemetry ingestion, behavioral anomaly detection, and immediate endpoint isolation handled by senior security engineers.",
      specs: "Uptime: 99.9% • Endpoints Monitored: 380+ • Mean Time to Isolate: < 4 min"
    },
    firmware: {
      eyebrow: "[ CORE SERVICE // FIRMWARE ]",
      title: "Device & Firmware Penetration Testing",
      body: "Binary reverse engineering, UART/SPI/JTAG interface hardening, secure boot verification, and cryptographic key storage audits.",
      specs: "Targets: ARM Cortex, RISC-V, ESP32, Custom ASICs • Deliverable: Full Remediation Patch"
    },
    network: {
      eyebrow: "[ CORE SERVICE // NETWORK ]",
      title: "Enterprise Zero-Trust Networking",
      body: "Eliminate implicit lateral trust with identity-aware proxies, encrypted WireGuard/IPsec meshes, and automated firewall policy verification.",
      specs: "Topology: Multi-Region Mesh • Encryption: WireGuard / TLS 1.3 • Latency Overhead: < 2 ms"
    },
    case1: {
      eyebrow: "[ CASE STUDY 01 // FINANCE ]",
      title: "24/7 Threat Containment for Multi-Branch Network",
      body: "Deployed automated endpoint telemetry and micro-segmented routing across 42 financial branches, neutralizing lateral movement attempts with zero service interruption.",
      specs: "Impact: 100% Threat Isolation • 0.00% Downtime • Deployment: 3 Weeks"
    },
    case2: {
      eyebrow: "[ CASE STUDY 02 // HARDWARE ]",
      title: "Industrial IoT & PCB Security Verification",
      body: "Conducted physical glitching, JTAG lock verification, and signed-firmware rollout across 14 industrial sensor and gateway board revisions prior to factory tape-out.",
      specs: "Impact: 14 Devices Verified • Secure Boot Enforced • Hardware Debug Ports Locked"
    },
    case3: {
      eyebrow: "[ CASE STUDY 03 // SOFTWARE ]",
      title: "Enterprise Web & Mobile Zero-Trust Platform",
      body: "Architected and shipped a unified web and mobile operations platform supporting 120k+ active users with hardware-key MFA and end-to-end encrypted APIs.",
      specs: "Impact: 120k+ Active Users • Zero-Trust Stack • 99.98% Availability"
    },
    article1: {
      eyebrow: "[ RESEARCH // OCT 2026 ]",
      title: "Hardware Security: Securing IoT Devices Before Production",
      body: "Pre-production hardware reviews catch exposed debug interfaces, unencrypted flash partitions, and weak RNG seeds before units ever leave the assembly line.",
      specs: "Topics: JTAG/SWD Lockout • Differential Power Analysis • Signed Bootchains"
    },
    article2: {
      eyebrow: "[ NETWORK // SEP 2026 ]",
      title: "Building Zero-Trust Enterprise Networks From Scratch",
      body: "How to transition legacy perimeter-based VPN networks into identity-authenticated, device-attested service meshes without disrupting engineering velocity.",
      specs: "Topics: mTLS Identity • Micro-Segmentation • Continuous Device Posture"
    },
    article3: {
      eyebrow: "[ DEFENSE // AUG 2026 ]",
      title: "Modern Threat Containment: Lessons From Real Audits",
      body: "Field notes from incident response engagements showing how automated isolation playbooks cut attacker dwell time from days to under four minutes.",
      specs: "Topics: Automated Isolation • Telemetry Correlation • Adversary Emulation"
    },
    portal: {
      eyebrow: "[ CLIENT PORTAL // PORTAL.REDDOT.TECH ]",
      title: "Secure Client Operations Portal",
      body: "Authorized clients can access live SOC telemetry, hardware audit reports, firmware SBOMs, and active incident tickets via mTLS-authenticated portal access.",
      specs: "Status: Operational • Auth: Hardware Key / SSO • Endpoint: portal.reddot.tech"
    }
  };

  const modal = document.getElementById("detailModal");
  const modalEyebrow = document.getElementById("modalEyebrow");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalSpecs = document.getElementById("modalSpecs");
  const modalClose = document.getElementById("modalClose");
  const modalCta = document.getElementById("modalCta");

  function openModal(key) {
    const item = MODAL_DATA[key];
    if (!item || !modal) return;
    modalEyebrow.textContent = item.eyebrow;
    modalTitle.textContent = item.title;
    modalBody.textContent = item.body;
    modalSpecs.textContent = item.specs;
    modal.hidden = false;
  }

  document.querySelectorAll("[data-modal]").forEach((btn) => {
    btn.addEventListener("click", () => openModal(btn.dataset.modal));
  });

  const portalBtn = document.getElementById("openPortalBtn");
  if (portalBtn) portalBtn.addEventListener("click", () => openModal("portal"));
  if (modalClose) modalClose.addEventListener("click", () => (modal.hidden = true));
  if (modalCta) modalCta.addEventListener("click", () => (modal.hidden = true));
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.hidden = true;
    });
  }

  // 6. Live Waveform Canvas (visibility-gated) & Console Rotation
  const waveCanvas = document.getElementById("waveformCanvas");
  if (waveCanvas) {
    const ctx = waveCanvas.getContext("2d");
    let phase = 0;
    let waveVisible = false;
    let waveRaf = 0;
    let lastWaveAt = 0;
    const isLowSpec = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
      (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    function drawWave(now) {
      if (!waveVisible || document.hidden) {
        waveRaf = 0;
        return;
      }
      waveRaf = requestAnimationFrame(drawWave);
      if (isLowSpec && now && (now - lastWaveAt) < 42) return;
      lastWaveAt = now || performance.now();
      const w = waveCanvas.width;
      const h = waveCanvas.height;
      ctx.clearRect(0, 0, w, h);
      // Left half: smooth analog sine wave
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const mid = w * 0.44;
      for (let x = 8; x <= mid; x += 2) {
        const env = Math.sin(((x - 8) / (mid - 8)) * Math.PI);
        const y = h / 2 + Math.sin(x * 0.09 + phase) * 16 * env;
        if (x === 8) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Right half: vertical telemetry spectrum bars
      ctx.fillStyle = "#222225";
      for (let x = mid + 10; x < w - 10; x += 6) {
        const norm = (x - mid) / (w - mid);
        const amp = Math.abs(Math.sin(norm * Math.PI * 2 + phase * 0.8)) * 22 + 3;
        ctx.fillRect(x, h / 2 - amp, 2, amp * 2);
      }
      phase += 0.05;
    }
    const wIo = new IntersectionObserver((entries) => {
      waveVisible = entries[0].isIntersecting;
      if (waveVisible && !waveRaf) drawWave();
    }, { threshold: 0.05 });
    wIo.observe(waveCanvas);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && waveVisible && !waveRaf) drawWave();
    });
  }

  const consoleLine = document.getElementById("liveConsoleLine");
  if (consoleLine) {
    const msgs = [
      "SOC // Monitoring 384 endpoints • 0 active breaches",
      "LAB // Firmware signature verified on REV-4.2 PCB",
      "NET // Zero-Trust mTLS mesh latency: 1.4 ms",
      "DEF // Automated threat containment: ARMED"
    ];
    let idx = 0;
    setInterval(() => {
      if (document.hidden) return;
      idx = (idx + 1) % msgs.length;
      consoleLine.textContent = msgs[idx];
    }, 3500);
  }
});
