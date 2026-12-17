# TarabayMais Turnover Roadmap

For the TarabayMais team · Digital Innovation Challenge 2026 · December 17, 2026

The two provincial files repeat the same requirements. In short, you submit **5 deliverables**, and PA-ISD (the province’s information systems division) checks **8 items**. Work through the steps below in order. A step is finished only when its “Done when” line is true.

## Step 1: Prepare

- [ ] Commit and tag the championship version so you can always return to it.
- [ ] Get a copy of the competition mechanics and read Item 5. You will sign an acknowledgment of it, and its text is not in the two files.
- [ ] Ask PA-ISD for the deadline, how to submit (GitHub or a folder), and who receives it.

**Done when:** you have a safe backup and know the deadline.

## Step 2: Refactor

- [ ] Run the scan and review `REFACTOR_PLAN.md`.
- [ ] Add the smoke-test checklist and basic tests.
- [ ] Fix High, then Medium, then Low items, testing after each phase.

**Done when:** the build passes and the main features still work, including offline logging and sync. If time is short, finish High items and go to Step 3.

## Step 3: Source code (deliverable 1)

- [ ] Include all editable code, assets, configuration templates and dependency files (`package.json` and lock files).
- [ ] Add `.env.example` with placeholders only.
- [ ] Remove real `.env` files, keys, service account files and `node_modules`. Replace any key that was ever committed.

**Done when:** the code is complete and contains no secrets. GitHub is optional.

## Step 4: Database (deliverable 2)

- [ ] Include the Prisma schema and migrations (or an SQL export).
- [ ] Add sample data with no real farmer information.
- [ ] Include the steps and permitted source files for loading the AI knowledge base.

**Done when:** an empty database can be rebuilt, including pgvector.

## Step 5: README and installation guide (deliverable 3)

- [ ] List the technology stack, software versions and prerequisites.
- [ ] Explain the configuration for Firebase, Supabase, Gemini, Redis and hosting.
- [ ] Write the exact commands to install and run the system.

**Done when:** someone new can run it using only the README.

## Step 6: System technical overview (deliverable 4)

One PDF with these nine sections. Short text, tables, diagrams and screenshots are enough.

- [ ] System overview: purpose and description
- [ ] Technology stack with versions
- [ ] Features and modules
- [ ] User roles and their access
- [ ] System architecture diagram
- [ ] Database structure (ERD or schema)
- [ ] Main workflows
- [ ] Third-party services, libraries and licenses
- [ ] Known limitations: unfinished features, bugs and constraints

**Done when:** all nine are filled in honestly.

## Step 7: Clean-install test

- [ ] Use a different computer or a fresh folder, with an empty database and new test keys.
- [ ] Follow only the README, ideally with a teammate who did not write it.
- [ ] Test the features you demonstrated, then fix whatever failed.

**Done when:** all 8 items pass:

1. The source code is complete and editable.
2. Dependencies and versions are identified.
3. The database can be recreated or restored.
4. The system installs and runs in an independent environment.
5. The demonstrated features work.
6. Access and credentials can be securely transferred or recreated.
7. Known limitations and third-party restrictions are documented.
8. PA-ISD has enough information to continue development.

## Step 8: Package and sign (deliverable 5)

Suggested folder, with README placed at the top level:

```
TeamName_TarabayMais/
  README.md
  01_Source_Code/
  02_Database/
  03_Documentation/
    System_Technical_Overview.pdf
    System_Turnover_Form.pdf
```

- [ ] Fill in the team name, project title, turnover date and rank on the certification.
- [ ] Check the boxes in Section A only for what you actually included.
- [ ] Have your authorized representative sign it. Leave Section B for PA-ISD.

**Done when:** the folder is complete and the form is signed.

## Step 9: Turn over

- [ ] Submit the package and walk PA-ISD through the installation.
- [ ] Give any access through a secure channel, not inside the folder. It is safer for PA-ISD to create its own accounts and keys.
- [ ] Fix any deficiencies they write in Remarks.
- [ ] Keep a copy of the form signed by both sides.

**Done when:** PA-ISD marks the status “Technically complete”.

## Not required at this stage

You do not need a full requirements specification, detailed design documents, long user manuals, security or load testing reports, production deployment, new features, enterprise documentation or a long-term support commitment.
