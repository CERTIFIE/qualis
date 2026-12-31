#!/usr/bin/env node
import { Cli } from "./cli.js";

process.exitCode = await Cli.main(process.argv.slice(2));
