---
title: WXP Beacon
summary: An AI-powered desktop assistant that spots problems on an employee's PC, walks them through a fix and escalates to IT with its findings.
role: Software engineer, device side (one of two engineers on a team of nine)
year: '2026'
stack:
  - C#
  - .NET
  - Full-stack web app (prototype)
order: 1
status: Announced Dec 2026, shipping Jan 2027
links:
  announcement: https://workforceexperience.hp.com/blog/new-ai-governance-and-employee-support-capabilities-coming-to-wxp/
art: globe
outcome: Grew from a three-month proof of concept into a product HP announced at HP Amplify in December 2026.
colorway: 0
---

HP Workforce Experience (WXP) helps a company's IT team manage and support its fleet of PCs. Until now its intelligence has mostly served IT. WXP Beacon extends it to employees directly: an assistant on the desktop that watches for problems on the PC, explains them in plain conversation, guides the fix and, when it can't solve something, opens a ticket for IT with its diagnostic findings and what has already been tried.

## The problem

When a PC misbehaves, most employees open a ticket and wait. IT then spends time diagnosing problems that are often routine. Beacon's goal is to answer in the moment: catch issues before they disrupt work, resolve the routine ones with the employee, and make escalations faster by sending IT the evidence up front.

## What I built

I worked on the device side of the proof of concept, one of two software engineers on a team of nine (including our manager and product manager):

- **The on-device agent**, in C# and .NET. It shares device information with the WXP back end and gives the AI in the cloud a way to run scripts on the machine, which is how Beacon diagnoses problems and carries out guided fixes.
- **A full-stack web app that hosted the chat interface** for the proof of concept. The product rollout uses a different interface, but this app is what we demonstrated with.

The AI itself ran on Azure AI Foundry and was built by teammates. My focus was the bridge between it and the PC.

The detailed architecture stays private for now.

## From proof of concept to product

We had a working proof of concept in internal release after about three months. I recorded the video demo that was shown to director-level leadership, and from there a much larger part of the organisation took the idea and turned it into a product for HP's customers. From our first day to customer availability is roughly ten months to a year.

HP announced Beacon at HP Amplify in December 2026, alongside WXP AI Command. It is expected to reach customers and channel partners starting in January 2027.

## What it taught me

This is the kind of work I like best: starting from a blank page, owning the outcome and pushing a rough idea far enough that other people can see what it could become.
