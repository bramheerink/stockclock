UUID := multiclock@gnome-shell-extension
EXT_DIR := $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
SRC := metadata.json extension.js prefs.js iata.js clock.js stocks.js tickers.js stylesheet.css
# gnome-extensions pack ships only extension.js/prefs.js/metadata.json/stylesheet.css/schemas.
# Everything else must be named explicitly, so derive it from SRC rather than hand-listing:
# forgetting one silently produces a zip that crashes on import.
EXTRA := $(filter-out metadata.json extension.js prefs.js stylesheet.css,$(SRC))
EXTRA_FLAGS := $(addprefix --extra-source=,$(EXTRA))
PACK := $(UUID).shell-extension.zip

.PHONY: schemas install link uninstall enable disable prefs reload help

help:
	@echo "Targets:"
	@echo "  make link       - compile schemas, symlink this dir into the extensions folder (dev)"
	@echo "  make install    - compile schemas, copy files (no symlink)"
	@echo "  make uninstall  - remove the installed copy/symlink"
	@echo "  make enable     - enable the extension"
	@echo "  make disable    - disable the extension"
	@echo "  make prefs      - open the preferences window"
	@echo "  make schemas    - compile the GSettings schema only"

schemas:
	glib-compile-schemas schemas/

install: schemas
	mkdir -p "$(EXT_DIR)/schemas"
	cp $(SRC) "$(EXT_DIR)/"
	cp schemas/*.xml schemas/gschemas.compiled "$(EXT_DIR)/schemas/"

link: schemas
	mkdir -p "$(HOME)/.local/share/gnome-shell/extensions"
	@if [ -e "$(EXT_DIR)" ] && [ ! -L "$(EXT_DIR)" ]; then \
	  echo "Refusing to overwrite non-symlink $(EXT_DIR). Run 'make uninstall' first."; \
	  exit 1; \
	fi
	ln -snf "$(CURDIR)" "$(EXT_DIR)"

uninstall:
	rm -rf "$(EXT_DIR)"

enable:
	gnome-extensions enable $(UUID)

disable:
	gnome-extensions disable $(UUID)

prefs:
	gnome-extensions prefs $(UUID)

reload: install
	@echo "On X11: Alt+F2, r, Enter. On Wayland: log out/in or use a nested shell:"
	@echo "  dbus-run-session -- gnome-shell --devkit"

pack: schemas
	rm -f $(PACK)
	gnome-extensions pack . $(EXTRA_FLAGS) --force
	@echo "Built $(PACK) — verifying every SRC file made it in:"
	@for f in $(SRC); do \
	  unzip -l $(PACK) | grep -q " $$f$$" || { echo "MISSING FROM ZIP: $$f"; exit 1; }; \
	done
	@echo "All $(words $(SRC)) source files present. Upload at https://extensions.gnome.org/upload/"
