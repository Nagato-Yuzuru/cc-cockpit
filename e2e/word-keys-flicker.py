# /// script
# requires-python = ">=3.15"
# dependencies = [
#     "pyte>=0.8.2",
# ]
# ///

"""Checks that word-keys keeps the draft from flickering in a real session.

The engine paints the editor's own word edit before a `prompt.edit` hook
answers, so word-keys takes the keys in `ui.key` instead. Mock tests cannot
see a frame, so this script starts Claude Code in a pseudo terminal, presses
ctrl+w on CJK text, and reads the screen after each output chunk.

A control run loads a copy of the plugin that answers `prompt.edit`. That run
must show the flicker, or the check cannot see a flicker at all and fails.

Exit status: 0 no flicker, 1 flicker, 2 the check itself does not work.
"""

import os
import pty
import shutil
import signal
import sys
import tempfile
import threading
import time
from pathlib import Path

import pyte

ROOT = Path(__file__).resolve().parent.parent
PLUGIN = ROOT / "plugins" / "word-keys"
CONTROL_REGISTER = """
import type { Register } from 'claude-code'
import { applyWidget, makeIsWordChar, widgetOf, WORD_KEYS } from './core.ts'

const isWordChar = makeIsWordChar('')

export const register: Register = on => {
  on('prompt.edit', { key: WORD_KEYS }, ($, e, next) => {
    const widget = e.key && widgetOf(e.key)
    return widget ? applyWidget(widget, e.text, e.cursor, isWordChar) : next(e)
  })
}
"""
# Stops installed copies of the plugin, so only the plugin under test answers.
SETTINGS = '{"enabledPlugins":{"word-keys@cc-cockpit":false,"zle-words@local-mods":false}}'

DRAFT = "hello 修复这个问题"
ZLE_RESULT = "hello 修复这个"
EDITOR_RESULT = "hello"
TRIALS = 4
ROWS, COLS = 40, 120


class Session:
    """One Claude Code session in a pseudo terminal, with its screen."""

    def __init__(self, plugin_dir: Path) -> None:
        self.screen = pyte.Screen(COLS, ROWS)
        self.stream = pyte.ByteStream(self.screen)
        self.lock = threading.Lock()
        self.prompts: list[str] = []
        pid, fd = pty.fork()
        if pid == 0:
            os.environ["TERM"] = "xterm-256color"
            os.environ["COLUMNS"], os.environ["LINES"] = str(COLS), str(ROWS)
            os.chdir(ROOT)
            os.execvp("claude", ["claude", "--plugin-dir", str(plugin_dir), "--settings", SETTINGS])
        self.pid, self.fd = pid, fd
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self) -> None:
        while True:
            try:
                chunk = os.read(self.fd, 65536)
            except OSError:
                return
            if not chunk:
                return
            with self.lock:
                self.stream.feed(chunk)
                line = self._prompt_line()
                if line is not None and (not self.prompts or self.prompts[-1] != line):
                    self.prompts.append(line)

    def _prompt_line(self) -> str | None:
        for row in reversed(self.screen.display):
            if row.lstrip().startswith("❯"):
                line = row.lstrip()[1:].replace("\xa0", " ").strip()
                # An empty box shows a suggestion such as `Try "..."`.
                return "" if line.startswith('Try "') else line
        return None

    def prompt(self) -> str | None:
        with self.lock:
            return self._prompt_line()

    def wait_for(self, want: str, timeout: float) -> None:
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            if self.prompt() == want:
                return
            time.sleep(0.05)
        raise TimeoutError(f"prompt is {self.prompt()!r}, not {want!r}")

    def send(self, data: str) -> None:
        os.write(self.fd, data.encode())

    def close(self) -> None:
        try:
            os.kill(self.pid, signal.SIGTERM)
            os.waitpid(self.pid, 0)
        except (ProcessLookupError, ChildProcessError):
            pass
        os.close(self.fd)


def flickers(plugin_dir: Path) -> list[bool]:
    """Presses ctrl+w on the draft TRIALS times; True where the editor result showed."""
    session = Session(plugin_dir)
    try:
        session.wait_for("", timeout=60)
        time.sleep(3)  # Lets the plugins load.
        results = []
        for _ in range(TRIALS):
            session.send(DRAFT)
            session.wait_for(DRAFT, timeout=10)
            time.sleep(0.5)
            with session.lock:
                start = len(session.prompts)
            session.send("\x17")
            session.wait_for(ZLE_RESULT, timeout=5)
            time.sleep(0.3)
            with session.lock:
                seen = session.prompts[start:]
            results.append(EDITOR_RESULT in seen)
            session.send("\x15")  # ctrl+u clears the draft.
            session.wait_for("", timeout=5)
        return results
    finally:
        session.close()


def main() -> int:
    with tempfile.TemporaryDirectory() as tmp:
        control = Path(tmp) / "word-keys"
        shutil.copytree(PLUGIN, control, ignore=shutil.ignore_patterns("*.test.ts"))
        (control / "hooks" / "register.ts").write_text(CONTROL_REGISTER)
        control_runs = flickers(control)
    runs = flickers(PLUGIN)
    print(f"control (prompt.edit): {control_runs}")
    print(f"word-keys (ui.key):    {runs}")
    if not any(control_runs):
        print("the control run shows no flicker, so this check cannot see one", file=sys.stderr)
        return 2
    if any(runs):
        print("word-keys flickers", file=sys.stderr)
        return 1
    print("no flicker")
    return 0


if __name__ == "__main__":
    sys.exit(main())
