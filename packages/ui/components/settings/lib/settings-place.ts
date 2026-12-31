/** The dialog of the settings, which every page has once. */
export class SettingsPlace {
  static readonly ID = "settings";

  static open(this: void): void {
    document.querySelector<HTMLDialogElement>(`dialog#${SettingsPlace.ID}`)?.showModal();
  }
}
