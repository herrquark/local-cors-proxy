#!/usr/bin/env node

import { startProxy } from '../lib/index.js';
import commandLineArgs, { OptionDefinition } from 'command-line-args';
import parseDuration from 'parse-duration';

const optionDefinitions: OptionDefinition[] = [
    { name: 'port', alias: 'p', type: Number, defaultValue: 8010 },
    {
        name: 'proxyPartial',
        type: String,
        defaultValue: '',
    },
    { name: 'proxyUrl', type: String },
    { name: 'credentials', type: Boolean, defaultValue: false },
    { name: 'origin', type: String, defaultValue: '*' },
    { name: 'maxAge', type: String, defaultValue: '' },
];

try {
    const args = commandLineArgs(optionDefinitions) as {
        port: number;
        proxyPartial: string;
        proxyUrl: string;
        credentials: boolean;
        origin: string;
        maxAge: string;
    };

    const options = { ...args, maxAge: parseDuration(args.maxAge) };

    if (!options.proxyUrl) {
        throw new Error('--proxyUrl is required');
    }

    startProxy(
        options.port,
        options.proxyUrl,
        options.proxyPartial,
        options.credentials,
        options.origin,
        options.maxAge || 0
    );
} catch (error) {
    console.error(error);
}
