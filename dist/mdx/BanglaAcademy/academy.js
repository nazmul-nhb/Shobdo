(() => {
	if (window.__academyTabsInitialized) return;
	window.__academyTabsInitialized = true;

	document.addEventListener("click", (event) => {
		const target = event.target instanceof Element ? event.target : null;
		const tab = target?.closest("[data-ba-sense-tab]");
		if (!tab) return;

		const group = tab.closest(".ba-group");
		if (!group) return;
		const selected = tab.getAttribute("data-ba-sense-tab");
		for (const button of group.querySelectorAll("[data-ba-sense-tab]")) {
			const active = button === tab;
			button.classList.toggle("is-active", active);
			button.setAttribute("aria-selected", String(active));
		}
		for (const panel of group.querySelectorAll("[data-ba-sense-panel]")) {
			const active = panel.getAttribute("data-ba-sense-panel") === selected;
			panel.classList.toggle("is-active", active);
			panel.hidden = !active;
		}
	});
})();
