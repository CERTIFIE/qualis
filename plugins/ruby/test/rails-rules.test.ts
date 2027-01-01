import { describe, expect, it } from "vitest";
import { linesOf } from "./helpers.js";

describe("SQL of Active Record", () => {
  it("tells values from names and constants", async () => {
    const code = [
      `User.where("name = '#{name}'")`,
      `User.where("age > " + age)`,
      `User.where(["id IN (#{ids.join(',')})"])`,
      `User.find_by_sql("SELECT * FROM users LIMIT #{params[:n]}")`,
      `User.where("name = ?", name)`,
      `User.where(name: name)`,
      `User.where("age > #{age.to_i} AND kind = #{KIND} AND x = #{connection.quote(x)}")`,
      `User.where("a.id = #{other}.id")`,
      `User.where("a.id IN (#{ids_sql})")`,
      `User.where("age > #{Integer(age)}")`,
      `User.where(clause)`,
      `robot.execute("move #{direction}")`,
      `User.where`,
    ];

    expect(await linesOf("rails-no-sql-injection", code.join("\n"))).toEqual([1, 2, 3, 4]);
  });

  it("asks to review names and fragments", async () => {
    const code = [
      `User.order("#{column} DESC")`,
      `User.order(Arel.sql("#{column} DESC"))`,
      `User.order(Arel.sql("name DESC"))`,
      `User.joins("JOIN #{Order.table_name} ON 1 = 1")`,
      `connection.execute("DROP TABLE #{table}")`,
      `User.where("a.id = #{other}.id")`,
    ];

    expect(await linesOf("rails-dynamic-sql-review", code.join("\n"))).toEqual([1, 2, 5, 6]);
  });

  it("reads heredocs, also laid out by a method, each with its own text", async () => {
    const code = [
      "execute(<<~SQL.squish)",
      "  UPDATE users SET name = '#{name}'",
      "SQL",
      "compare(<<~A, <<~B)",
      "  SELECT #{a}",
      "A",
      "  SELECT 1",
      "B",
      "select_all(<<~SQL)",
      "  SELECT 1",
      "SQL",
      "TABLE = 'users'.freeze",
      'select_all("SELECT * FROM t WHERE x = #{TABLE}" " AND y = \'#{y}\'")',
    ];

    expect(await linesOf("rails-no-sql-injection", code.join("\n"))).toEqual([1, 13]);
  });
});

describe("requests", () => {
  it("rails-no-open-redirect looks at where the address starts", async () => {
    const code = [
      "redirect_to params[:url]",
      "redirect_to params.fetch(:url, root_path).to_s, allow_other_host: true",
      "redirect_to(params[:url] || root_path)",
      "redirect_to ok ? params[:url] : root_path",
      'redirect_to "#{params[:url]}?done=1"',
      'redirect_to "/orders/#{params[:id]}"',
      "redirect_to order_path(params[:id])",
      "redirect_to params[:url], allow_other_host: false",
      "redirect_to action: params[:id]",
      "redirect_back_or_to params[:url]",
      "redirect_to @order",
    ];

    expect(await linesOf("rails-no-open-redirect", code.join("\n"))).toEqual([1, 2, 3, 4, 5, 10]);
  });

  it("rails-no-dynamic-render reads the name, the options and the inline text", async () => {
    const code = [
      'render "pages/#{params[:page]}"',
      "render partial: params[:part], locals: { a: 1 }",
      "render({ template: params[:t] })",
      'render inline: "<p>#{name}</p>"',
      'render inline: "<p>ok</p>"',
      "render json: params[:a]",
      "component.render params[:a]",
      "render :show",
    ];

    expect(await linesOf("rails-no-dynamic-render", code.join("\n"))).toEqual([1, 2, 3, 4]);
    expect(await linesOf("rails-no-dynamic-render", "<%= render params[:a] %>", "a.html.erb")).toEqual([1]);
  });

  it("rails-no-unsafe-reflection follows the name from the request", async () => {
    const code = [
      "params[:type].classify.constantize",
      '"Reports::#{params[:type]}".safe_constantize',
      "Object.const_get(params[:type])",
      "order.public_send(params[:event])",
      "order.public_send(event)",
      "name.constantize",
      "Mailer.send(:deliver, params[:a])",
    ];

    expect(await linesOf("rails-no-unsafe-reflection", code.join("\n"))).toEqual([1, 2, 3, 4]);
  });

  it("rails-no-path-traversal looks at the path, not at the content", async () => {
    const code = [
      "send_file Rails.root.join('files', params[:name])",
      "File.read(File.join(DIR, params[:name]))",
      "File.write(path, params[:text])",
      "FileUtils.cp(source, params[:name])",
      "File.read(File.basename(params[:name]))",
      "File.exist?(params[:name])",
      "File.open('a' + params[:name])",
      "reader.read(params[:name])",
    ];

    expect(await linesOf("rails-no-path-traversal", code.join("\n"))).toEqual([1, 2, 4, 7]);
  });

  it("rails-no-csrf-bypass leaves the test environment alone", async () => {
    const setting = "config.action_controller.allow_forgery_protection = false";

    expect(
      await linesOf("rails-no-csrf-bypass", "skip_forgery_protection only: :hook\nskip_forgery_protection"),
    ).toEqual([1, 2]);

    expect(await linesOf("rails-no-csrf-bypass", "skip_before_action :login\na = false")).toEqual([]);
    expect(await linesOf("rails-no-csrf-bypass", setting)).toEqual([1]);
    expect(await linesOf("rails-no-csrf-bypass", setting, "config/environments/test.rb")).toEqual([]);
  });
});

describe("views", () => {
  it("rails-no-unescaped-output accepts what is constant or already escaped", async () => {
    const code = [
      "raw(body)",
      "body.html_safe",
      '"<b>".html_safe',
      '"<b>#{h(name)}</b>".html_safe',
      "raw(sanitize(body))",
      "raw(('—' * depth))",
      "raw(body.html_safe)",
      "connection.raw(body)",
      "raw(a, b)",
      "html_safe",
    ];

    expect(await linesOf("rails-no-unescaped-output", code.join("\n"))).toEqual([1, 2, 7]);
  });

  it("rails-no-unescaped-output reads the tags of a template, not those of plain text", async () => {
    const template = ["<p><%= raw a %></p>", "<%== b %>", "<%= c %>", "<%== t('title') -%>"].join("\n");

    expect(await linesOf("rails-no-unescaped-output", template, "show.html.erb")).toEqual([1, 2]);
    expect(await linesOf("rails-no-unescaped-output", template, "show.text.erb")).toEqual([]);
  });
});

describe("models and settings", () => {
  it("rails-anchored-format knows both ways to validate", async () => {
    const code = [
      "validates_format_of :a, with: /^a/",
      "validates :a, format: /a$/",
      "validates :a, format: { with: /\\Aa\\$/ }",
      "validates :a, format: { with: PATTERN }",
      "validates :a, presence: true",
      "form.validates :a, format: /^a/",
    ];

    expect(await linesOf("rails-anchored-format", code.join("\n"))).toEqual([1, 2]);
  });

  it("rails-no-skipped-validations tells models from arrays", async () => {
    const code = [
      "user.save(validate: false)",
      "user.save",
      "User.insert({ name: name })",
      "names.insert(0, name)",
      "user.toggle!(:admin)",
    ];

    expect(await linesOf("rails-no-skipped-validations", code.join("\n"))).toEqual([1, 3, 5]);
  });

  it("rails-no-disabled-ssl leaves the environments of the developers alone", async () => {
    const setting = "config.force_ssl = false";

    expect(await linesOf("rails-no-disabled-ssl", setting, "config/environments/production.rb")).toEqual([1]);
    expect(await linesOf("rails-no-disabled-ssl", setting, "config/environments/development.rb")).toEqual([]);
  });

  it("rails-use-time-zone ignores what does not depend on the zone", async () => {
    const code = ["Time.now", "Time.now.utc", "Time.now.to_i", "DateTime.now.hour", "Time.current", "clock.now"];

    expect(await linesOf("rails-use-time-zone", code.join("\n"))).toEqual([1, 4]);
  });
});
