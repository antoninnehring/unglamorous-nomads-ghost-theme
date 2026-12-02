import { defineConfig } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import babel from '@rollup/plugin-babel';
import terser from '@rollup/plugin-terser';
import postcss from 'rollup-plugin-postcss';
import atImport from 'postcss-import';
import postcssPresetEnv from 'postcss-preset-env';
import { resolve } from "path";
import livereload from 'rollup-plugin-livereload';

export default defineConfig([{
    input: 'assets/js/index.js',
    output: {
        dir: "assets/built",
        sourcemap: true,
        format: 'iife',
        plugins: [terser()]
    },
    plugins: [
        commonjs(),
        nodeResolve(),
        babel({ babelHelpers: 'bundled' }),
        postcss({
            extract: true,
            sourceMap: true,
            plugins: [
                atImport(),
                // no custom-properties fallback: it copied every var() declaration with its :root value
                // (+41 KB) for browsers without CSS variables, none of which the site supports anyway
                postcssPresetEnv({ features: { 'custom-properties': false } })
            ],
            minimize: true,
        }),
        process.env.BUILD !== "production" && livereload({
            watch: resolve('.'),
            extraExts: ['hbs'],
            exclusions: [resolve('node_modules')]
        }),
    ]
}, {
    // three.js books: a bundle of their own, loaded only on pages that show a book (index.js › book3d)
    input: 'assets/js/book3d.js',
    output: { file: 'assets/built/book3d.js', format: 'iife', sourcemap: true, plugins: [terser()] },
    plugins: [nodeResolve(), commonjs()]
}])
