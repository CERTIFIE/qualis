import { describe, expect, it } from "vitest";
import { inLines, linesOf } from "./helpers.js";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "jquery-html-injection",
    [1, 2, 3, 4, 5, 6, 7],
    [
      "$('#a').html(name);",
      "$list.append('<li>' + name + '</li>');",
      "jQuery(`<p>${name}</p>`).appendTo('#a');",
      "window.jQuery('#a').find('b').html(load());",
      "$(location.hash);",
      "$('#a').before(location.search);",
      "(function ($) { $('#a').html(name); })(jQuery);",
      "$('#a').html('<b>ok</b>'); $('#a').html(); $('#a').html($other); $('#a').html(() => text); $('#a').append(item);",
      "$('#a').append('<p>' + 'ok' + '</p>'); $('#' + id); $('#a').text(name); list.append('<li>' + name); $(this);",
    ],
  ],
  ["jquery-html-injection", [], ["import { load } from 'cheerio'; const $ = load(page); $('a').html(name);"]],
  ["jquery-html-injection", [2], ["import $ from 'jquery';", "$('a').html(name);"]],
  ["jquery-html-injection", [], ["import { $ } from 'zx'; $('a').html(name);"]],
  [
    "jquery-removed-api",
    [1, 2, 3, 4, 5, 6],
    [
      "if ($.browser.msie) { stop(); }",
      "$('a').size();",
      "$.ajax('/a').error(warn);",
      "$('img').load(() => show());",
      "const a = $.trim(b);",
      "$item.andSelf();",
      "$('#a').load('/a.html'); $.ajax('/a').done(f); list.size(); $.ajax; $.toString(); $.ajax('/a').fail(f); $('a').show();",
    ],
  ],
  [
    "jquery-deprecated-event",
    [1, 2],
    ["$('a').bind('click', f);", "$a.undelegate('b');", "f.bind(this); $('a').on('click', f);"],
  ],
  [
    "jquery-native-equivalent",
    [1, 2],
    ["$.each(a, f);", "$.extend({}, a);", "$.extend(true, {}, a); $('a').each(f); $.ajax(a); _.each(a, f);"],
  ],
  [
    "jquery-sync-request",
    [1, 2],
    [
      "$.ajax('/a', { async: false });",
      "$.ajaxSetup({ async: false });",
      "$.ajax({ async: true }); $.get({ async: false }); $.ajax('/a');",
    ],
  ],
  [
    "jquery-remote-code",
    [1, 2, 3, 4],
    [
      "$.getJSON('https://a.example/b?callback=?', f);",
      "$.getScript(url);",
      "$.get('//a.example/b.js', f, 'script');",
      "$.ajax('https://a.example/b', { dataType: 'jsonp' });",
      "$.getScript('/js/a.js'); $.getScript('js/a.js'); $.ajax({ url: `/js/${name}.js`, dataType: 'script' });",
      "$.getJSON('https://a.example/b', f); $.each(a, f);",
    ],
  ],
  [
    "jquery-unhandled-request",
    [1, 2, 3],
    [
      "$.get('/a', show);",
      "$.ajax({ url: '/a', success: show });",
      "$.getJSON('/a').then(show);",
      "$.ajax({ url: '/a', error: warn }); $.ajax({ url: '/a', complete() {} }); $.ajax(options); $.ajax({ ...options });",
      "$.get('/a').done(show).fail(warn); $.get('/a').then(show, warn); const a = $.get('/a'); $.getScript('/a.js');",
    ],
  ],
  ["jquery-unhandled-request", [], ["$(document).ajaxError(warn); $.get('/a', show);"]],
  [
    "jquery-attribute-state",
    [1, 2],
    [
      "$('a').attr('disabled', true);",
      "$a.removeAttr('checked');",
      "$('a').attr('href'); node.attr('checked'); $('a').attr(name);",
    ],
  ],
  [
    "jquery-repeated-search",
    [2],
    [
      "function a() { $('b').a(); $('b').a(); $('b').a(); $('c').a(); $('<p>').a(); $('<p>').a(); $('<p>').a(); $('<p>').a(); }",
      "const c = () => { $('b').a(); $('b').a(); $('b').a(); $('b').a(); };",
      "function d() { $('b').a(); $('b').a(); $(e).a(); $('b', e).a(); f(() => { $('b').a(); $('b').a(); }); }",
    ],
  ],
];

describe("rules about jQuery", () => {
  it.each(CASES)("%s reports the lines %j", async (id, reported, code) => {
    expect(await inLines(id, code)).toEqual(reported);
  });

  it("knows jQuery also by its declaration", async () => {
    const code = "declare const $: any;\ndeclare const name: string;\n$('a').html(name);";

    expect(await linesOf("jquery-html-injection", code)).toEqual([3]);
  });
});
