# Graph Report - c:\Users\Regondi Calidad\Desktop\QM\TalentTrack  (2026-11-17)

## Corpus Check
- 47 files · ~107,001 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 277 nodes · 665 edges · 15 communities (10 shown, 5 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12

## God Nodes (most connected - your core abstractions)
1. `Store` - 60 edges
2. `AppController` - 47 edges
3. `Sanitizer` - 32 edges
4. `runUnitTests()` - 13 edges
5. `LeaveEngine` - 12 edges
6. `keywords` - 11 edges
7. `Exporter` - 10 edges
8. `DigitalSignaturePad` - 10 edges
9. `runE2ETests()` - 10 edges
10. `runComponentTests()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `runSecurityTests()` --references--> `Sanitizer`  [EXTRACTED]
  tests/security.test.js → src/utils/sanitizer.js
- `runUnitTests()` --references--> `Sanitizer`  [EXTRACTED]
  tests/unit.test.js → src/utils/sanitizer.js
- `runE2ETests()` --references--> `LeaveEngine`  [EXTRACTED]
  tests/e2e.test.js → src/modules/leaves/leaveEngine.js
- `runUnitTests()` --references--> `LeaveEngine`  [EXTRACTED]
  tests/unit.test.js → src/modules/leaves/leaveEngine.js
- `runE2ETests()` --references--> `LsdExporter`  [EXTRACTED]
  tests/e2e.test.js → src/modules/payroll/lsdExporter.js

## Import Cycles
- None detected.

## Communities (15 total, 5 thin omitted)

### Community 2 - "Community 2"
Cohesion: 0.11
Nodes (25): CREDENTIAL_TYPES, ExpirationEngine, STATUS_LEVELS, EppEngine, LEAVE_STATUS, LEAVE_TYPES, LeaveEngine, CCT_CATALOG (+17 more)

### Community 3 - "Community 3"
Cohesion: 0.10
Nodes (13): RFC-4180, app, AlertDispatcher, Exporter, SKILL_CATEGORIES, SKILL_LEVELS, SkillsEngine, STANDARD_SKILLS (+5 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (25): author, description, keywords, license, name, private, scripts, build (+17 more)

### Community 5 - "Community 5"
Cohesion: 0.20
Nodes (7): runIntegrationTests(), main(), TestHarness, __dirname, __filename, projectRoot, runSecurityTests()

### Community 6 - "Community 6"
Cohesion: 0.17
Nodes (11): __dirname, __filename, indexPath, packageJsonPath, parts, pkg, projectRoot, publicDir (+3 more)

### Community 7 - "Community 7"
Cohesion: 0.20
Nodes (9): background_color, description, display, icons, name, orientation, short_name, start_url (+1 more)

### Community 9 - "Community 9"
Cohesion: 0.29
Nodes (6): __dirname, __filename, pkg, projectRoot, publicDir, versionData

### Community 10 - "Community 10"
Cohesion: 0.33
Nodes (5): __dirname, __filename, MIME_TYPES, root, server

## Knowledge Gaps
- **61 isolated node(s):** `name`, `short_name`, `description`, `start_url`, `display` (+56 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Store` connect `Community 0` to `Community 2`, `Community 3`, `Community 5`?**
  _High betweenness centrality (0.246) - this node is a cross-community bridge._
- **Why does `AppController` connect `Community 1` to `Community 8`, `Community 2`, `Community 3`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **Why does `Sanitizer` connect `Community 1` to `Community 8`, `Community 2`, `Community 3`, `Community 5`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **What connects `name`, `short_name`, `description` to the rest of the system?**
  _61 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.10194805194805195 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.13829787234042554 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.1109936575052854 - nodes in this community are weakly interconnected._