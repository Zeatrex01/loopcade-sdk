interface Window {
  /** Optional: where the player is right now, for development notes. A flat object, at most 20 fields. See DEV-NOTES.md. */
  devNotesContext?: () => Record<string, string | number | boolean>;
}
