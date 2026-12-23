> **Archived setup (23 December 2026):** Automatic macOS workflows now run on GitHub-hosted `macos-26` or `macos-26-intel`, not the owner's Mac. The following instructions are retained only for an explicitly requested future self-hosted setup. The existing runner service can be stopped locally when idle.

# Running the macOS jobs on Shawn's own Mac

Every macOS job in this repo now asks for a self-hosted runner:

```yaml
runs-on: [self-hosted, macOS]
```

That covers the Apple builds (iOS, macOS), the Apple TV, Apple Watch and Vision
Pro builds, the App Store Connect metadata and screenshot jobs, the simulator
crash test and the audio server check. The Linux jobs (Android, website,
pronunciation audits) stay on GitHub-hosted Ubuntu, where they are cheaper and
already working.

Until the Mac runner is online, those jobs sit in the queue rather than fail.

## One-time setup on the Mac

1. **Xcode.** Install the Xcode the builds pin, then select it and accept it:

   ```bash
   sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
   sudo xcodebuild -license accept
   xcodebuild -runFirstLaunch
   ```

   The workflows run `brew install xcodegen` themselves, so nothing else needs
   installing ahead of time. Signing certificates, App Store Connect keys and
   tokens still arrive through GitHub Actions secrets; nothing is copied to the Mac
   by hand.

2. **Get the runner.** Open
   `https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/settings/actions/runners/new`
   and copy the download command it shows. It names the current runner version and
   the `osx-arm64` (Apple Silicon) or `osx-x64` (Intel) build:

   ```bash
   mkdir -p ~/actions-runner-kjb && cd ~/actions-runner-kjb
   curl -o actions-runner.tar.gz -L <the URL the page gives>
   tar xzf actions-runner.tar.gz
   ```

3. **Register it** with the token from the same page (the token expires after an
   hour, so register in the same sitting):

   ```bash
   ./config.sh \
     --url https://github.com/kingjamesbiblereaderadmin/kjb-reader-github \
     --token <TOKEN FROM THE PAGE> \
     --name kjb-mac \
     --labels kjb-mac \
     --work _work
   ```

   `self-hosted` and `macOS` are applied automatically; `kjb-mac` is an extra label
   so a second Mac can be targeted later without touching the workflows.

4. **Keep it running** across logout and reboot:

   ```bash
   ./svc.sh install
   ./svc.sh start
   ./svc.sh status
   ```

5. **The extension repo needs its own runner**, because a runner belongs to one
   repository. Same steps with a second folder and the other URL:

   ```bash
   mkdir -p ~/actions-runner-ext && cd ~/actions-runner-ext
   # download and unpack as above
   ./config.sh \
     --url https://github.com/kingjamesbiblereaderadmin/kjb-reader-extension \
     --token <TOKEN FROM THAT PAGE> \
     --name kjb-mac-ext --labels kjb-mac --work _work
   ./svc.sh install && ./svc.sh start
   ```

## Things worth knowing

- The Apple TV and Watch builds were pinned to an Intel runner because GitHub's
  ARM pool kept cancelling without allocating one. That was a queue problem, not an
  architectural one, so the pin is gone. If a simulator build misbehaves on an Apple
  Silicon Mac, say so and the pin comes back as a label instead.
- A self-hosted runner keeps whatever it writes under `_work`; the workflows clean
  up after themselves, but `~/actions-runner-kjb/_work` is where a stuck build will
  leave its artefacts.
- To go back to GitHub's machines, put the old label back on the job, for example
  `runs-on: macos-26`, or `macos-15-intel` for the TV and Watch jobs.

## The script

`scripts/setup-kjb-runner.sh` does steps 2 to 4 above in one go: it reads the
latest runner version from GitHub, downloads the right architecture, registers the
runner with the `kjb-mac` label, and installs the background service.

```bash
./scripts/setup-kjb-runner.sh kingjamesbiblereaderadmin/kjb-reader-github <TOKEN>
./scripts/setup-kjb-runner.sh kingjamesbiblereaderadmin/kjb-reader-extension <TOKEN>
```

With no arguments it asks for the repository and the token. It warns if Xcode is
missing or not selected, and it is safe to run twice: an already-registered folder
is left alone and the service is simply restarted.

### Both runners in one file

`scripts/setup-kjb-runners.command` does both repositories in one sitting. It opens
each repository's runner page so the token is a copy and paste, downloads the runner,
registers it, installs the service, and prints the status. Double-click it in Finder,
or run it from Terminal.

## Homebrew

The Apple jobs install XcodeGen themselves, but a self-hosted runner's shell does not
read your login PATH, so `/opt/homebrew/bin` is not on it by default. The workflows now
add it before calling `brew`. Homebrew itself still has to be installed once:

```bash
command -v brew || /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

The first Watch build after the move failed at exactly this point, on a runner that
otherwise worked: it was picked up as `kjb-mac` with labels `self-hosted, macOS`.
