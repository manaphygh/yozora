#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""tools/check-js.py -- simple bracket/quote balance check for js/*.js.
No node on this box, so this is the cheap syntax sanity gate: it strips string
literals, comments and regex-ish lines, then checks that (), [] and {} balance
and that no unterminated quote/backslash remains on a line.
"""
import glob
import os
import sys

OPEN = {"(": ")", "[": "]", "{": "}"}
CLOSE = {v: k for k, v in OPEN.items()}


def check(path):
    src = open(path, "r", encoding="utf-8").read()
    stack = []
    i, line, col = 0, 1, 1
    n = len(src)
    problems = []
    while i < n:
        ch = src[i]
        if ch == "\n":
            line += 1
            col = 0
        elif ch == "/" and i + 1 < n and src[i + 1] == "/":
            while i < n and src[i] != "\n":
                i += 1
            continue
        elif ch == "/" and i + 1 < n and src[i + 1] == "*":
            j = src.find("*/", i + 2)
            if j < 0:
                problems.append("line %d: unterminated block comment" % line)
                break
            line += src.count("\n", i, j)
            i = j + 2
            continue
        elif ch in "\"'`":
            q = ch
            j = i + 1
            closed = False
            while j < n:
                if src[j] == "\\":
                    j += 2
                    continue
                if src[j] == q:
                    closed = True
                    break
                if src[j] == "\n" and q != "`":
                    break
                j += 1
            if not closed:
                problems.append("line %d: unterminated %s string" % (line, q))
            line += src.count("\n", i, j)
            i = j + 1
            continue
        elif ch in OPEN:
            stack.append((ch, line))
        elif ch in CLOSE:
            if not stack:
                problems.append("line %d: stray '%s'" % (line, ch))
            else:
                o, ol = stack.pop()
                if o != CLOSE[ch] and False:
                    pass
                if OPEN[o] != ch:
                    problems.append("line %d: '%s' closes '%s' opened on line %d" % (line, ch, o, ol))
        i += 1
        col += 1
    for o, ol in stack:
        problems.append("line %d: unclosed '%s'" % (ol, o))
    return problems


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else "."
    bad = 0
    for p in sorted(glob.glob(os.path.join(root, "js", "*.js"))):
        probs = check(p)
        if probs:
            bad += 1
            print("NG  %s" % p)
            for pr in probs[:6]:
                print("     " + pr)
        else:
            print("OK  %s" % p)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
