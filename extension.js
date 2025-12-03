import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Clutter from 'gi://Clutter';
import St from 'gi://St';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const MAX_RESULTS = 5;

const LauncherDialog = GObject.registerClass(
class LauncherDialog extends ModalDialog.ModalDialog {
    constructor(settings) {
        super({
            styleClass: 'launcher-dialog',
            destroyOnClose: false
        });

        this._settings = settings;
        this._appSystem = Shell.AppSystem.get_default();
        this._selectedIndex = 0;
        this._currentResults = [];

        this.contentLayout.style_class = 'launcher-box';
        this.contentLayout.vertical = true;
        this.contentLayout.width = 600;

        // Header
        let header = new St.BoxLayout({ vertical: false });
        let title = new St.Label({ 
            text: 'Launcher',
            style_class: 'launcher-title',
            y_align: Clutter.ActorAlign.CENTER
        });
        header.add_child(title);

        let space = new St.Widget({ x_expand: true });
        header.add_child(space);

        let closeBtn = new St.Button({
            label: ' X ',
            style_class: 'launcher-close-button',
            reactive: true,
            can_focus: true,
            y_align: Clutter.ActorAlign.CENTER
        });
        closeBtn.connect('clicked', () => this.close());
        header.add_child(closeBtn);
        
        this.contentLayout.add_child(header);

        // Entry
        this._entry = new St.Entry({
            style_class: 'launcher-entry',
            can_focus: true,
            hint_text: 'Uygulama ara...',
            x_expand: true
        });
        this.contentLayout.add_child(this._entry);

        // Results
        this._resultsBox = new St.BoxLayout({
            vertical: true,
            style_class: 'launcher-results',
            x_expand: true
        });
        this.contentLayout.add_child(this._resultsBox);

        // Events
        this._entry.clutter_text.connect('text-changed', () => this._onTextChanged());
        this._entry.clutter_text.connect('activate', () => this._activateSelected());
        
        this._entry.clutter_text.connect('key-press-event', (actor, event) => {
            return this._handleKeyPress(event);
        });
    }

    _handleKeyPress(event) {
        let symbol = event.get_key_symbol();
        
        if (symbol === Clutter.KEY_Escape) {
            this.close();
            return Clutter.EVENT_STOP;
        } else if (symbol === Clutter.KEY_Down) {
            this._selectNext();
            return Clutter.EVENT_STOP;
        } else if (symbol === Clutter.KEY_Up) {
            this._selectPrev();
            return Clutter.EVENT_STOP;
        }
        
        return Clutter.EVENT_PROPAGATE;
    }

    open() {
        super.open();
        this._entry.set_text('');
        this._resultsBox.destroy_all_children();
        this._currentResults = [];
        this._entry.grab_key_focus();
    }

    _onTextChanged() {
        let text = this._entry.get_text().toLowerCase().trim();
        this._resultsBox.destroy_all_children();
        this._currentResults = [];
        this._selectedIndex = 0;

        if (text === '') return;

        let apps = this._appSystem.get_installed();
        let results = [];

        for (let app of apps) {
            let name = app.get_name().toLowerCase();
            let id = app.get_id().toLowerCase();
            if (name.includes(text) || id.includes(text)) {
                results.push(app);
            }
        }

        results = results.slice(0, MAX_RESULTS);
        this._currentResults = results;
        this._redrawResults();
    }

    _redrawResults() {
        this._resultsBox.destroy_all_children();

        for (let i = 0; i < this._currentResults.length; i++) {
            let app = this._currentResults[i];
            let isSelected = (i === this._selectedIndex);
            
            let row = new St.BoxLayout({
                style_class: 'launcher-result-item',
                vertical: false,
                x_align: Clutter.ActorAlign.START,
                y_align: Clutter.ActorAlign.CENTER
            });

            if (isSelected) {
                row.add_style_class_name('selected');
            }

            try {
                let icon = new St.Icon({
                    gicon: app.get_icon(),
                    icon_size: 24,
                    style_class: 'launcher-result-icon'
                });
                row.add_child(icon);
            } catch (e) { }

            let label = new St.Label({
                text: app.get_name(),
                y_align: Clutter.ActorAlign.CENTER
            });
            row.add_child(label);

            this._resultsBox.add_child(row);
        }
    }

    _selectNext() {
        if (this._currentResults.length === 0) return;
        this._selectedIndex = (this._selectedIndex + 1) % this._currentResults.length;
        this._redrawResults();
    }

    _selectPrev() {
        if (this._currentResults.length === 0) return;
        this._selectedIndex = (this._selectedIndex - 1 + this._currentResults.length) % this._currentResults.length;
        this._redrawResults();
    }

    _activateSelected() {
        if (this._currentResults.length > 0 && this._currentResults[this._selectedIndex]) {
            this._currentResults[this._selectedIndex].activate();
            this.close();
        }
    }
});

export default class LauncherExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._launcher = new LauncherDialog(this._settings);

        Main.wm.addKeybinding(
            'toggle-launcher',
            this._settings,
            Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => {
                if (this._launcher.state === ModalDialog.State.OPENED || 
                    this._launcher.state === ModalDialog.State.OPENING) {
                    this._launcher.close();
                } else {
                    this._launcher.open();
                }
            }
        );
    }

    disable() {
        Main.wm.removeKeybinding('toggle-launcher');
        if (this._launcher) {
            this._launcher.close(); 
            this._launcher = null;
        }
        this._settings = null;
    }
}
