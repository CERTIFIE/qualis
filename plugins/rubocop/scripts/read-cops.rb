# frozen_string_literal: true

# Writes cops.json: the cops of RuboCop, rubocop-rails and rubocop-performance that the rule pack offers, read from the
# default configuration of the installed gems. Run it after an update of the gems: ruby scripts/read-cops.rb

require "json"
require "yaml"

DEPARTMENTS = {
  "rubocop" => %w[Lint Security],
  "rubocop-rails" => %w[Rails],
  "rubocop-performance" => %w[Performance]
}.freeze

LEFT_OUT = {
  "Lint/Syntax" => "a syntax error is a diagnostic of the analysis, not an issue",
  "Lint/CopDirectiveSyntax" => "the comment may name a cop of an extension that is not installed or not used",
  "Lint/RedundantCopDisableDirective" => "the comment may disable a cop that the rule pack does not run",
  "Lint/ArgumentMismatch" => "needs the project index",
  "Lint/DeprecatedReference" => "needs the project index",
  "Lint/NameTypo" => "needs the project index",
  "Lint/SuperArgumentMismatch" => "needs the project index",
  "Lint/UnusedPrivateMethod" => "needs the project index"
}.freeze

# The paths of the default configuration are relative to the project; the rule pack gives RuboCop absolute ones.
def anywhere(patterns)
  patterns.map { |pattern| pattern.start_with?("**/") ? pattern : "**/#{pattern}" }
end

def cop(gem, name, settings)
  {
    name: name,
    gem: gem,
    description: settings["Description"].delete_suffix(" See reference for more information.").sub(/\.+\z/, ""),
    onByDefault: settings["Enabled"] != false,
    Include: settings["Include"] && anywhere(settings["Include"]),
    Exclude: settings["Exclude"] && anywhere(settings["Exclude"])
  }.compact
end

def cops_of(gem, departments)
  file = File.join(Gem::Specification.find_by_name(gem).gem_dir, "config", "default.yml")
  entries = YAML.safe_load_file(file, permitted_classes: [Regexp, Symbol], aliases: true)

  entries.filter_map do |name, settings|
    next unless departments.include?(name.split("/").first) && name.include?("/")

    cop(gem, name, settings) unless LEFT_OUT.key?(name)
  end
end

cops = DEPARTMENTS.flat_map { |gem, departments| cops_of(gem, departments) }

File.write(File.join(__dir__, "..", "cops.json"), "#{JSON.pretty_generate(cops)}\n")
