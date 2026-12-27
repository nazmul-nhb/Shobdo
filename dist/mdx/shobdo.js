/** biome-ignore-all lint/correctness/noInnerDeclarations: Intentional */

(() => {
	if (window.__shobdoInitialized) return;
	window.__shobdoInitialized = true;

	function setSectionCollapsed(section, collapsed) {
		if (!section) return;
		section.classList.toggle("is-collapsed", collapsed);
		var btn = section.querySelector("[data-shobdo-toggle]");
		if (btn) {
			btn.setAttribute("aria-expanded", String(!collapsed));
			btn.textContent = collapsed ? "দেখুন" : "লুকান";
		}
	}

	document.addEventListener("click", (event) => {
		var toggleBtn = event.target.closest("[data-shobdo-toggle]");
		if (toggleBtn) {
			var section = toggleBtn.closest(".shobdo-section");
			if (section) {
				setSectionCollapsed(
					section,
					!section.classList.contains("is-collapsed"),
				);
			}
			return;
		}

		var fontBtn = event.target.closest("[data-shobdo-font]");
		if (fontBtn) {
			var entryEl = fontBtn.closest(".shobdo-entry");
			if (!entryEl) return;
			var dir = fontBtn.getAttribute("data-shobdo-font");
			var current = parseFloat(
				entryEl.style.getPropertyValue("--shobdo-scale") || "1",
			);
			var next =
				dir === "up"
					? Math.min(1.4, current + 0.1)
					: Math.max(0.8, current - 0.1);
			entryEl.style.setProperty("--shobdo-scale", next.toFixed(2));
		}
	});
})();

// mdict --title dist/mdx/title.html --description dist/mdx/description.html -a dist/mdx/shobdo.txt "dist/mdx/Shobod Bangla Dictionary.mdx"
// mdict -q "অভিধান" "dist/mdx/Shobod Bangla Dictionary.mdx"
