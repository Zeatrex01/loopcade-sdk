# Loopcade editorial review

Copy quality.example.json to loopcade.quality.json. Use actual in-game strings and Turkish listing copy plus English _en fields. Run npm run quality. Upload the review JSON to the admin calculator for review. A passing report never publishes or enables downloads.

Score controls out of 25, visual design 20, feedback 15, repeat play 15, stability 10, listing 10 and usability 5. 80–100 showcase by genre, 70–79 casual, 0–69 exclude. A reviewer can exclude any score for weak art direction, a trivial loop, excessive mobile complexity or gambling cues. Choose swipe only when vertical navigation does not steal gameplay gestures. Library placement does not certify offline play.

Start in English, including on a Turkish device. The standalone template honors an explicit `?lang=tr` or `?lang=en`. Hosted games honor an explicit `welcome.locale` when `Loopcade.host.get('localeExplicit') === true`. Otherwise use the manually saved game preference, then a legacy host locale if no flag is present, then English. Never infer a choice from the browser. Reapply a late welcome to open menus and the canvas without starting or resuming a round. Keep brand names. Check every screen in both languages at 320 and 390 CSS pixels. Test Turkish characters and switching mid-round without losing progress. Verify gameplay, feedback and the first retry yourself. Checks are declarations, not telemetry.

Check the Turkish and English screens in the real game. Do not put instructions into images. Review the first round, the visual style, the fit on phones and the audience age by hand. A one-tap game can also reach the showcase with strong feedback and a reason to play again.
