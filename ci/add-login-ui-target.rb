require 'xcodeproj'
root = File.expand_path('..', __dir__)
path = File.join(root, 'ios/FuehrerscheinVietDuc/FuehrerscheinVietDuc.xcodeproj')
project = Xcodeproj::Project.open(path)
app = project.targets.find { |t| t.name == 'FuehrerscheinVietDuc' }
raise 'App target missing' unless app
target = project.new_target(:ui_test_bundle, 'LoginSmokeTests', :ios, '15.0')
target.add_dependency(app)
group = project.main_group.new_group('LoginSmokeTests')
file = group.new_file(File.join(root, 'ci/LoginSmokeTests.swift'))
target.source_build_phase.add_file_reference(file)
target.build_configurations.each do |configuration|
  configuration.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = 'com.ronnguyen.fuehrerscheinvietduc.public.smoketests'
  configuration.build_settings['PRODUCT_NAME'] = 'LoginSmokeTests'
  configuration.build_settings['SWIFT_VERSION'] = '5.0'
  configuration.build_settings['GENERATE_INFOPLIST_FILE'] = 'YES'
  configuration.build_settings['TEST_TARGET_NAME'] = app.name
  configuration.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'
  configuration.build_settings['TARGETED_DEVICE_FAMILY'] = '1,2'
end
project.save
scheme_path = File.join(path, 'xcshareddata/xcschemes/FuehrerscheinVietDuc.xcscheme')
scheme = Xcodeproj::XCScheme.new(scheme_path)
scheme.add_test_target(target)
scheme.save_as(path, 'FuehrerscheinVietDuc', true)
puts 'Added UI target only in ephemeral CI checkout'
