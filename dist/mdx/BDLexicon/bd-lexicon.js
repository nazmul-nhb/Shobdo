(() => {
	if (window.__bdLexiconInitialized) return;
	window.__bdLexiconInitialized = true;

	function setCollapsed(section, collapsed, button, body) {
		button.setAttribute("aria-expanded", String(!collapsed));
		button.textContent = collapsed ? "দেখুন" : "লুকান";

		if (collapsed) {
			body.style.height = `${body.scrollHeight}px`;
			body.style.opacity = "1";
			requestAnimationFrame(() => {
				section.classList.add("is-collapsed");
				body.style.height = "0px";
				body.style.opacity = "0";
			});
			return;
		}

		section.classList.remove("is-collapsed");
		body.style.height = "0px";
		body.style.opacity = "0";
		requestAnimationFrame(() => {
			body.style.height = `${body.scrollHeight}px`;
			body.style.opacity = "1";
		});
		const onTransitionEnd = (event) => {
			if (event.propertyName !== "height") return;
			body.removeEventListener("transitionend", onTransitionEnd);
			if (!section.classList.contains("is-collapsed")) {
				body.style.height = "auto";
			}
		};
		body.addEventListener("transitionend", onTransitionEnd);
	}

	document.addEventListener("click", (event) => {
		const target = event.target instanceof Element ? event.target : null;
		if (!target) return;

		const senseTab = target.closest("[data-bd-sense-tab]");
		if (senseTab) {
			const switcher = senseTab.closest(".bd-sense-switcher");
			if (!switcher) return;
			const selected = senseTab.getAttribute("data-bd-sense-tab");
			for (const tab of switcher.querySelectorAll("[data-bd-sense-tab]")) {
				const active = tab === senseTab;
				tab.classList.toggle("is-active", active);
				tab.setAttribute("aria-selected", String(active));
			}
			for (const panel of switcher.querySelectorAll("[data-bd-sense-panel]")) {
				const active = panel.getAttribute("data-bd-sense-panel") === selected;
				panel.classList.toggle("is-active", active);
				panel.hidden = !active;
			}
			return;
		}

		const synonymTab = target.closest("[data-bd-syn-tab]");
		if (synonymTab) {
			const tabs = synonymTab.closest(".bd-synonyms");
			if (!tabs) return;
			const selected = synonymTab.getAttribute("data-bd-syn-tab");
			for (const tab of tabs.querySelectorAll("[data-bd-syn-tab]")) {
				const active = tab === synonymTab;
				tab.classList.toggle("is-active", active);
				tab.setAttribute("aria-selected", String(active));
			}
			for (const panel of tabs.querySelectorAll("[data-bd-syn-panel]")) {
				const active = panel.getAttribute("data-bd-syn-panel") === selected;
				panel.classList.toggle("is-active", active);
				panel.hidden = !active;
			}
			return;
		}

		const toggle = target.closest("[data-bd-toggle]");
		if (toggle) {
			const section = toggle.closest(".bd-section");
			const body = section?.querySelector(".bd-section-body");
			if (section && body) {
				setCollapsed(
					section,
					!section.classList.contains("is-collapsed"),
					toggle,
					body,
				);
			}
			return;
		}

		const fontButton = target.closest("[data-bd-font]");
		if (!fontButton) return;
		const entry = fontButton.closest(".bd-entry");
		if (!entry) return;
		const direction = fontButton.getAttribute("data-bd-font");
		const current = Number.parseFloat(
			entry.style.getPropertyValue("--bd-scale") || "1",
		);
		const next =
			direction === "up"
				? Math.min(1.5, current + 0.1)
				: Math.max(0.75, current - 0.1);
		entry.style.setProperty("--bd-scale", next.toFixed(2));
	});
})();
