#!/usr/bin/env python3
"""A Qualis language plugin for CSV files, written in Python with the standard library only.

It runs as a separate process: the host starts it and they talk JSON-RPC 2.0 over stdin and stdout, one JSON
message per line. stdout carries only protocol messages; logs go to stderr or to the host as `log` notifications.
"""

import json
import re
import sys

RFC_4180 = {
    "publisher": "IETF",
    "id": "RFC 4180",
    "title": "Common Format and MIME Type for Comma-Separated Values (CSV) Files, section 2",
    "url": "https://www.rfc-editor.org/rfc/rfc4180#section-2",
}

MANIFEST = {
    "apiVersion": 1,
    "id": "csv",
    "name": "CSV",
    "version": "1.0.0",
    "description": "Ragged rows and padded fields in CSV files (RFC 4180).",
    "languages": [{"id": "csv", "name": "CSV", "extensions": [".csv"]}],
    "rules": [
        {
            "id": "csv:ragged-row",
            "name": "Every record should have as many fields as the header",
            "languages": ["csv"],
            "type": "bug",
            "severity": "major",
            "tags": ["data"],
            "enabledByDefault": True,
            "effortMinutes": 5,
            "description": "Reports a record whose number of fields differs from the first record's.",
            "rationale": "RFC 4180 asks every line of a file to have the same number of fields. A record with one "
            "field too many or too few shifts its values into the wrong columns of whatever reads it.",
            "references": [RFC_4180],
            "noncompliantExample": "name,age\nAda,36,London",
            "compliantExample": "name,age,city\nAda,36,London",
        },
        {
            "id": "csv:padded-field",
            "name": "Fields should not start or end with spaces",
            "languages": ["csv"],
            "type": "code-smell",
            "severity": "minor",
            "tags": ["data"],
            "enabledByDefault": True,
            "effortMinutes": 1,
            "description": "Reports a field with spaces or tabs before or after its value.",
            "rationale": "RFC 4180 says that spaces are part of a field and must not be ignored, so `a, b` holds "
            "the value ` b`, which compares unequal to `b` in most programs that read the file.",
            "references": [RFC_4180],
            "noncompliantExample": "name,city\nAda, London",
            "compliantExample": "name,city\nAda,London",
        },
    ],
}


class InvalidParams(Exception):
    """A request whose params the plugin cannot accept: answered with error -32602."""


def send(message):
    """Writes one protocol message to stdout, as one line, and flushes it."""
    sys.stdout.write(json.dumps(message, separators=(",", ":")) + "\n")
    sys.stdout.flush()


def log(level, message):
    """Sends a log notification; warnings and errors become diagnostics of the report."""
    send({"jsonrpc": "2.0", "method": "log", "params": {"level": level, "message": message}})


def width(text):
    """The length of a text in UTF-16 code units: the unit of Qualis columns."""
    return len(text.encode("utf-16-le")) // 2


def parse(content):
    """The records of a CSV text, as lists of fields: (raw text, line, first column, last column + 1)."""
    records, fields = [], []
    line, column = 1, 1
    start = (1, 1, 0)
    in_quotes = False
    i = 0

    def end_field(at):
        fields.append((content[start[2] : at], start[0], start[1], column))

    while i < len(content):
        char = content[i]

        if in_quotes:
            in_quotes = char != '"' or content[i + 1 : i + 2] == '"'
            step = 2 if char == '"' and in_quotes else 1
        elif char == '"':
            in_quotes, step = True, 1
        elif char == ",":
            end_field(i)
            start, step = (line, column + 1, i + 1), 1
        elif char in "\r\n":
            end_field(i)
            records.append(fields)
            fields = []
            step = 2 if content[i : i + 2] == "\r\n" else 1
            line, column = line + 1, 1
            start = (line, 1, i + step)
        else:
            step = 1

        if char not in "\r\n" or in_quotes:
            column += width(content[i : i + step])

        if char in "\r\n" and in_quotes:
            line, column = line + 1, 1

        i += step

    if content[start[2] :] or fields:
        end_field(len(content))
        records.append(fields)

    # A blank line is not a record.
    return [r for r in records if not (len(r) == 1 and r[0][0] == "")]


def issues_of(records, enabled):
    """The issues of the enabled rules."""
    issues = []
    expected = len(records[0]) if records else 0

    for record in records[1:]:
        if "csv:ragged-row" in enabled and len(record) != expected:
            first, last = record[0], record[-1]
            issues.append(
                {
                    "ruleId": "csv:ragged-row",
                    "message": f"This record has {len(record)} fields; the header has {expected}.",
                    "range": {"startLine": first[1], "startColumn": first[2], "endLine": last[1], "endColumn": last[3]},
                }
            )

    for record in records:
        for raw, line, start, end in record:
            if "csv:padded-field" in enabled and raw.strip() and raw != raw.strip(" \t"):
                issues.append(
                    {
                        "ruleId": "csv:padded-field",
                        "message": "This field starts or ends with spaces, which are part of its value.",
                        "range": {"startLine": line, "startColumn": start, "endLine": line, "endColumn": end},
                    }
                )

    return issues


def analyze_file(params):
    """A file analysis: the issues of the enabled rules and the measures of the file."""
    content = params["content"]
    enabled = {rule["id"] for rule in params["rules"]}
    records = parse(content)
    lines = re.split(r"\r\n|\r|\n", content)

    if len(lines) > 1 and lines[-1] == "":
        lines.pop()

    code_lines = [n for n, text in enumerate(lines, start=1) if text.strip()]

    return {
        "issues": issues_of(records, enabled),
        "measures": {
            "lines": len(lines),
            "ncloc": len(code_lines),
            "commentLines": 0,
            "functions": 0,
            "classes": 0,
            "statements": len(records),
            "complexity": 0,
            "cognitiveComplexity": 0,
        },
        "codeLines": code_lines,
        # Nothing in a data file is executed: no line is to cover, and the file does not lower the coverage.
        "executableLines": [],
    }


def initialize(params):
    if params.get("apiVersion") != 1:
        raise InvalidParams(f"API version {params.get('apiVersion')} is not supported; this plugin speaks version 1")

    return MANIFEST


def prepare(params):
    log("debug", f"{len(params['files'])} CSV files to analyse")

    return None


HANDLERS = {
    "initialize": initialize,
    "prepare": prepare,
    "analyzeFile": analyze_file,
    "shutdown": lambda params: None,
}


def answer(message):
    """Answers one request with its result, or with a JSON-RPC error."""
    handler = HANDLERS.get(message.get("method"))
    reply = {"jsonrpc": "2.0", "id": message["id"]}

    if handler is None:
        reply["error"] = {"code": -32601, "message": f"Unknown method {message.get('method')}"}
    else:
        try:
            reply["result"] = handler(message.get("params") or {})
        except InvalidParams as error:
            reply["error"] = {"code": -32602, "message": str(error)}
        except Exception as error:  # Any other failure is reported to the host, which shows the message.
            reply["error"] = {"code": -32603, "message": f"{type(error).__name__}: {error}"}

    send(reply)


def main():
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8", newline="\n")

    for line in sys.stdin:
        if not line.strip():
            continue

        try:
            message = json.loads(line)
        except ValueError:
            send({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "The line is not valid JSON"}})
            continue

        if "id" in message:
            answer(message)
        elif message.get("method") == "exit":
            return
        # Other notifications are ignored, as the protocol asks.


if __name__ == "__main__":
    main()
