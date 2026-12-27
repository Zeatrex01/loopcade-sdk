# Loopcade editorial review

For an optional local review, copy quality.example.json to loopcade.quality.json. Use real in-game strings, Turkish listing copy and English _en fields. Run `npm run quality` if you want feedback. Starting, building and playing the game never require this review. Keep the result local unless the developer asks to share it.

Score controls out of 25, visual design 20, feedback 15, repeat play 15, stability 10, listing 10 and usability 5. 80–100 showcase by genre, 70–79 casual, 0–69 exclude. A reviewer can exclude any score for weak art direction, a trivial loop, excessive mobile complexity or gambling cues. Choose swipe only when vertical navigation does not steal gameplay gestures. Library placement does not certify offline play.

Use the site locale first, then a saved user choice, then device language (tr or English fallback). Keep brand names. Check every screen in both languages at 320 and 390 CSS pixels. Test Turkish characters and switching mid-round without losing progress. Verify gameplay, feedback and the first retry yourself. Checks are declarations, not telemetry.

Check the Turkish and English screens in the real game. Do not put instructions into images. Review the first round, the visual style, the fit on phones and the audience age by hand. A one-tap game can also reach the showcase with strong feedback and a reason to play again.
