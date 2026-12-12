# Accessibility audit

**P2 · Verified · Addressed · Low complexity.** The month grid needs meaningful names when multiple dates repeat across months. Date buttons announce the full date and state and expose selected state. Navigation is labelled, colour has a legend and the date field offers a second route. The dashboard date controls expose their pressed state. Verify Tab, Shift+Tab, Enter and Space with Playwright and a screen reader during pilot.

**P2 · Potential risk · Medium complexity.** A single browser and visual sample cannot establish WCAG conformance. Check the calendar, booking errors, status announcements, modal focus, contrast and reflow with real large text and assistive technology. Use 200% zoom, keyboard-only navigation, NVDA with Chromium and VoiceOver with Safari against the public and admin critical paths. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
