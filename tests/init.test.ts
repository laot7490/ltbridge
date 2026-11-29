import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { tempDirectory } from "./temp-directory";
import path from "node:path";
import { test } from "node:test";
import { buildSync } from "esbuild";
import prompts from "prompts";
import { initProject } from "../src/cli/init";
import { version } from "../package.json";

test("initializes a new resource using the selected build options", (t) => {
	const root = tempDirectory(t, "ltbridge-init-");
	const resource = path.join(root, "resource");
	fs.mkdirSync(resource);
	const manifest = path.join(resource, "fxmanifest.lua");
	fs.writeFileSync(manifest, "fx_version 'cerulean'\ngame 'gta5'\n");
	const runner = path.join(root, "init.cjs");
	buildSync({
		stdin: {
			contents: `
				import prompts from "prompts";
				import { initProject } from "./src/cli/init";
				prompts.inject([true, false, true, false]);
				initProject(process.cwd()).catch((error) => {
					console.error(error);
					process.exitCode = 1;
				});
			`,
			resolveDir: process.cwd(),
		},
		bundle: true,
		platform: "node",
		outfile: runner,
	});
	fs.copyFileSync(path.resolve("dist/modules.dat"), path.join(root, "modules.dat"));
	execFileSync(process.execPath, [runner], { cwd: resource });
	assert.deepEqual(JSON.parse(fs.readFileSync(path.join(resource, "ltbridge/config.json"), "utf8")), {
		bundle: true,
		minify: false,
		debug: true,
		modules: [],
		version,
	});
	assert.match(fs.readFileSync(path.join(resource, "ltbridge/modules/shared.lua"), "utf8"), /@license LT Bridge/);
	assert.match(fs.readFileSync(path.join(resource, "ltbridge/api.lua"), "utf8"), /^--- @meta/);
	assert.match(fs.readFileSync(manifest, "utf8"), /ltbridge\/modules\/shared\.lua/);
});

test("cancelling any setup question preserves an initialized resource", async (t) => {
	const root = tempDirectory(t, "ltbridge-init-");
	const config = path.join(root, "ltbridge/config.json");
	const manifest = path.join(root, "fxmanifest.lua");
	fs.mkdirSync(path.dirname(config));
	const original = '{"modules":["@Notify"],"extra":true}';
	fs.writeFileSync(config, original);
	fs.writeFileSync(manifest, "client_script 'main.lua'\n");
	for (let answered = 0; answered < 4; answered++) {
		prompts.inject([true, ...Array<boolean>(answered).fill(false), new Error("cancel")]);
		await initProject(root);
		assert.equal(fs.readFileSync(config, "utf8"), original);
		assert.equal(fs.readFileSync(manifest, "utf8"), "client_script 'main.lua'\n");
		assert.ok(!fs.existsSync(path.join(root, "ltbridge/modules")));
	}
});
