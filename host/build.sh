#!/bin/sh
# Builds the kernel of the server as Debian packages: Linux 7.4, the PVM patches
# that podos keeps for it, and the six of ours in host/patches.
#
#   host/build.sh WORK OUT
#
# Build it on the release the server runs: virtax compiles its host module there,
# with the same major version of gcc.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1" "$2"
work=$(cd "$1" && pwd)
out=$(cd "$2" && pwd)

linux=7.4
linux_sum=59e4a4492710120c2bbbb4308a230137d40e5c3addfda656ef443153f02c5db6
# PodUtils/podos: kernels/linux/patches/pvm-74, 57 patches
podos=0578ccffc4ad89f7ee99c854d406c2d26278c14a

cd "$work"
[ -f linux-$linux.tar.xz ] ||
	curl -fsSLO https://cdn.kernel.org/pub/linux/kernel/v7.x/linux-$linux.tar.xz
echo "$linux_sum  linux-$linux.tar.xz" | sha256sum -c --quiet
[ -d podos ] || git init -q podos
git -C podos cat-file -e $podos 2>/dev/null ||
	git -C podos fetch -q --depth 1 https://github.com/PodUtils/podos $podos
rm -rf pvm-74 linux-$linux
git -C podos archive $podos:kernels/linux/patches pvm-74 | tar x

tar xf linux-$linux.tar.xz
cd linux-$linux
for patch in ../pvm-74/*.patch "$here"/patches/*.patch; do
	patch -p1 -s <"$patch"
done

cp "$here/config" .config
make olddefconfig
grep -q '^CONFIG_KVM_PVM=m' .config
DEB_BUILD_PROFILES=pkg.linux-upstream.nokerneldbg \
	make CC="${CC:-gcc}" KDEB_PKGVERSION="${PKGVERSION:-1}" -j"$(nproc)" bindeb-pkg

rm -f ../linux-libc-dev_*.deb
mv ../linux-image-*.deb ../linux-headers-*.deb "$out/"
ls -l "$out"
