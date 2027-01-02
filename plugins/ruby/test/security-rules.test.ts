import { describe, expect, it } from "vitest";
import { linesOf } from "./helpers.js";

/** The start of an address in clear, which the lint of this repository does not want written. */
const CLEAR = ["http", ""].join("://");

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "no-ssrf",
    [1, 2, 3, 4, 5, 6],
    [
      "Net::HTTP.get(URI(params[:url]))",
      "HTTParty.get(params.fetch(:url).strip, timeout: 5)",
      "def a; uri = URI.parse(params[:u]); Net::HTTP.start(uri); end",
      'Faraday.get("https://#{params[:host]}/a")',
      "RestClient::Request.new; Faraday.new(url: request.headers['X-Url'])",
      "URI.open(params[:url] || 'a')",
      'HTTParty.get("https://a.example/#{params[:id]}")',
      'HTTParty.get("#{BASE}/#{params[:id]}"); HTTParty.get(Rails.configuration.api + params[:id])',
      "def b; url = params[:url]; return unless ALLOWED.include?(url); HTTParty.get(url); end",
      "HTTParty.get(url); cache.get(params[:url]); HTTParty.post('https://a.example', body: params[:a])",
      "def c; case params[:d] when 'a' then HTTParty.get(params[:d]) end; end",
      "def e; HTTParty.get(params[:f]) if params[:f] =~ /a/; end",
    ],
  ],
  [
    "no-clear-text",
    [1, 2, 3],
    [
      `HTTParty.get("${CLEAR}api.acme.io/a")`,
      `uri = URI("${CLEAR}api.acme.io/#{id}")`,
      `base_uri "${CLEAR}api.acme.io"`,
      `HTTParty.get("${CLEAR}localhost:3000"); a = "${CLEAR}api.acme.io"; URI("https://api.acme.io")`,
    ],
  ],
  [
    "no-request-regex",
    [1, 2],
    [
      "a = /x#{params[:q]}/",
      "Regexp.new(params[:q])",
      "Regexp.new(Regexp.escape(params[:r])); /#{q}/; Regexp.new('a'); /a/",
    ],
  ],
  ["slow-regex", [1, 2], ["a = /^(a+)+$/i", "Regexp.new('(b*)*c')", "a = /a+/; Regexp.new(b); /(a+)#{b}+/"]],
  [
    "unverified-jwt",
    [1, 2, 3, 4, 5],
    [
      "JWT.decode(a, nil, false)",
      "JWT.decode(a, key, true, algorithm: 'none')",
      "JWT.decode(a, key, true, { algorithms: ['HS256', :none] })",
      "JWT.decode(a, nil)",
      "JWT.decode(a, key, true, algorithm: 'HS256', verify_expiration: false)",
      "JWT.decode(a, key, true, algorithm: 'HS256'); JWT.encode(a, nil); Base64.decode(a, nil)",
    ],
  ],
  [
    "predictable-secret",
    [1, 2, 3, 4, 5],
    [
      "token = rand(9).to_s",
      "user.reset_token = Random.rand(9)",
      "def session_id = Random.new.bytes(8)",
      "a = { salt: letters.sample(8).join }",
      "@otp = Kernel.rand",
      "color = rand(9); token = letters.sample(8, random: SecureRandom); token = SecureRandom.hex",
      "letters.shuffle; token = player.rand",
    ],
  ],
  [
    "weak-password-hash",
    [1, 2, 3, 4],
    [
      "Digest::SHA256.hexdigest(salt + user.password)",
      "OpenSSL::PKCS5.pbkdf2_hmac(a, salt, 1000, 32, digest)",
      "OpenSSL::KDF.pbkdf2_hmac(a, salt: b, iterations: 1_000, length: 32, hash: 'SHA256')",
      "BCrypt::Password.create(a, cost: 4)",
      "Digest::SHA256.hexdigest(content); BCrypt::Password.create(password)",
      "OpenSSL::KDF.pbkdf2_hmac(password, salt: b, iterations: 600_000); BCrypt::Password.create(a, cost: 12)",
    ],
  ],
  [
    "timing-unsafe-comparison",
    [1, 2, 3],
    [
      "a if signature == expected",
      "a if request.headers['X-Signature'] != digest(body)",
      "a if params[:api_key] == ENV.fetch('API_TOKEN')",
      "a if signature == nil || signature == 'x' || api_key.size == size",
      "a if b == c || token == following",
    ],
  ],
  [
    "logged-secret",
    [1, 2, 3, 4],
    [
      'logger.info("a #{user.password}")',
      "Rails.logger.debug(api_key)",
      "puts password",
      "@logger.warn({ token: access_token })",
      "logger.info(password.size); logger.info(mask(password)); vault.info(password)",
      "logger.info('a', user: user.name); p",
    ],
  ],
  [
    "log-injection",
    [1, 2],
    [
      'logger.info("a #{params[:b]}")',
      'def a; name = params[:name]; Rails.logger.warn("a " + name); end',
      'logger.info("a #{params[:b].inspect}"); logger.info(params[:b]); logger.info("a #{b}")',
    ],
  ],
  [
    "no-old-tls",
    [1, 2, 3],
    [
      "http.ssl_version = :TLSv1",
      "ctx.min_version = OpenSSL::SSL::TLS1_1_VERSION",
      "connect(ssl_version: 'SSLv3')",
      "http.min_version = OpenSSL::SSL::TLS1_2_VERSION; http.ssl_version = :TLSv1_2; a.version = :TLSv1",
    ],
  ],
  [
    "fixed-iv",
    [1, 2, 3],
    [
      "cipher.iv = '0000'",
      'cipher.iv = "\\0" * 16',
      "def a; iv = 'abc'; cipher.iv = iv; end",
      "def b; iv = cipher.random_iv; cipher.iv = iv; end",
      "cipher.key = 'abc'; cipher.iv = data[0, 16]; iv = 'abc'",
    ],
  ],
  [
    "short-rsa-key",
    [1, 2],
    [
      "OpenSSL::PKey::RSA.new(1024)",
      "OpenSSL::PKey::RSA.generate(1_024)",
      "OpenSSL::PKey::RSA.new(4096); OpenSSL::PKey::RSA.new(pem); Queue.new(10)",
    ],
  ],
  [
    "no-external-entities",
    [1, 2, 3],
    [
      "Nokogiri::XML(a) { |c| c.noent }",
      "Nokogiri::XML(a, nil, nil, Nokogiri::XML::ParseOptions::DTDLOAD)",
      "LibXML::XML.default_substitute_entities = true",
      "Nokogiri::XML(a) { |c| c.strict.nonet }; noent; LibXML::XML.default_substitute_entities = false",
    ],
  ],
  [
    "archive-path",
    [1, 2, 3],
    [
      "def a(zip) zip.each { |entry| entry.extract(File.join(b, entry.name)) } end",
      "def c(tar) tar.each { |e| path = File.join(b, e.full_name); File.open(path, 'wb') } end",
      "def d(zip) zip.each { |zip_entry| FileUtils.mkdir_p(zip_entry.name) } end",
      "def e(zip) zip.each { |entry| File.write(File.join(b, File.basename(entry.name)), c) } end",
      "def f(user) File.write(user.name, a); File.read(entry.name); end",
    ],
  ],
  [
    "world-writable",
    [1, 2, 3, 4, 5],
    [
      "File.chmod(0777, a)",
      "FileUtils.chmod('a+w', a)",
      "FileUtils.mkdir(a, mode: 0o777)",
      "File.open(a, 'w', 0666)",
      "FileUtils.chmod_R('u=rw,o+w', a)",
      "File.chmod(0755, a); FileUtils.chmod('u+w', a); File.open(a, 'w'); FileUtils.chmod('go-w', a)",
      "File.chmod(mode, a); a(mode: 'production'); File.chmod(600, a)",
    ],
  ],
  [
    "open-cors",
    [1, 2, 3],
    [
      "allow { origins '*' }",
      "headers['Access-Control-Allow-Origin'] = '*'",
      "a = { 'Access-Control-Allow-Origin' => '*' }",
      "allow { origins 'https://a.example' }; headers['Access-Control-Allow-Origin'] = origin; a['b'] = '*'",
    ],
  ],
  [
    "insecure-cookie",
    [1, 2, 3, 4, 5],
    [
      "cookies[:session_id] = id",
      "cookies.signed[:theme] = { value: 1, httponly: false }",
      "cookies.permanent[:token] = { value: 1, httponly: true }",
      "Rails.application.config.session_store :cookie_store, key: 'a', secure: false",
      "cookies['auth'] = { value: 1, secure: true }",
      "cookies[:token] = { value: 1, httponly: true, secure: true }; cookies[:theme] = 'dark'",
      "Rails.application.config.session_store :cookie_store, key: 'a'; session[:token] = 1; list[0] = token",
    ],
  ],
  [
    "exposed-error",
    [4, 5, 6],
    [
      "begin",
      "  go",
      "rescue A => e",
      "  render json: { error: e.backtrace }",
      "  render json: { error: e }",
      "  render(plain: e.full_message)",
      "  render json: { error: e.message }",
      "  log(e); head 500",
      "end",
      "render json: { error: e }",
    ],
  ],
  [
    "rails-missing-authorization",
    [1],
    [
      "class AController < ActionController::Base; def create; end; end",
      "class BController < ActionController::API; def index; end; private; def create; end; end",
      "class SessionsController < ActionController::Base; def create; end; end",
      "class CController < Devise::BaseController; def create; end; end",
      "class D < ActionController::Base; def create; end; end",
    ],
  ],
  [
    "rails-unrestricted-upload",
    [1, 2, 3],
    [
      "class A < CarrierWave::Uploader::Base; storage :file; end",
      "def a; File.write(Rails.root.join('public', params[:f].original_filename), b); end",
      "def b; FileUtils.cp(params[:f].tempfile, Rails.public_path); end",
      "class B < CarrierWave::Uploader::Base; def extension_allowlist = %w[png]; end",
      "def c; File.write(Rails.root.join('public', 'a.txt'), b); end",
      "class C < Base; end",
    ],
  ],
];

describe("the security rules", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    expect([...new Set(await linesOf(id, code.join("\n")))]).toEqual(reported);
  });

  it("exposed-error reads the settings of production", async () => {
    const code = "Rails.application.configure do\n  config.consider_all_requests_local = true\nend";

    expect(await linesOf("exposed-error", code, "config/environments/production.rb")).toEqual([2]);
    expect(await linesOf("exposed-error", code, "config/environments/development.rb")).toEqual([]);
  });
});
