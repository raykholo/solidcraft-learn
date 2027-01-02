cask "solidcraft-learn" do
  version "0.1.16"
  sha256 "0000000000000000000000000000000000000000000000000000000000000000"

  url "https://github.com/raykholo/solidcraft-learn/releases/download/v#{version}/SolidCraft-Learn-#{version}-macos.dmg"
  name "SolidCraft Learn"
  desc "Free course that teaches CAD inside SolidCraft"
  homepage "https://github.com/raykholo/solidcraft-learn"

  livecheck do
    url :url
    strategy :github_latest
  end

  depends_on macos: :big_sur

  app "SolidCraft Learn.app"

  zap trash: "~/Library/Application Support/io.github.raykholo.solidcraft_learn"

  caveats <<~EOS
    SolidCraft Learn is not signed with an Apple Developer ID. The first time you open it,
    click Done in the box macOS shows, then open System Settings > Privacy & Security and
    click Open Anyway.

    Removing the app leaves the lessons in SolidCraft. To take them out too, click
    Remove the lessons in the app first.
  EOS
end
