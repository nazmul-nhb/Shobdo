(() => {
	if (window.__simpleBengaliInitialized) return;
	window.__simpleBengaliInitialized = true;

	document.addEventListener("click", (event) => {
		const target = event.target instanceof Element ? event.target : null;
		if (!target) return;

		const tab = target.closest("[data-simple-tab]");
		if (tab) {
			const entry = tab.closest(".simple-entry");
			if (!entry) return;
			const activeName = tab.getAttribute("data-simple-tab");
			for (const button of entry.querySelectorAll("[data-simple-tab]")) {
				const active = button === tab;
				button.classList.toggle("is-active", active);
				button.setAttribute("aria-selected", String(active));
			}
			for (const panel of entry.querySelectorAll("[data-simple-panel]")) {
				const active = panel.getAttribute("data-simple-panel") === activeName;
				panel.classList.toggle("is-active", active);
				panel.hidden = !active;
			}
			return;
		}

		const fontButton = target.closest("[data-simple-font]");
		if (!fontButton) return;
		const entry = fontButton.closest(".simple-entry");
		if (!entry) return;
		const direction = fontButton.getAttribute("data-simple-font");
		const current = Number.parseFloat(
			entry.style.getPropertyValue("--simple-scale") || "1",
		);
		const next = direction === "up"
			? Math.min(1.5, current + 0.1)
			: Math.max(0.75, current - 0.1);
		entry.style.setProperty("--simple-scale", next.toFixed(2));
	});
})();
