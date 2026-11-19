<template>
  <div>
    <nav :class="{ 'has-custom-titlebar': hasCustomTitlebar }">
      <Win32Titlebar v-if="enableWin32Titlebar" />
      <LinuxTitlebar v-if="enableLinuxTitlebar" />
      <div class="navigation-buttons">
        <router-link to="/" class="faze-wordmark" aria-label="Heina Radio 首页">
          <img src="/heina-mark.svg" alt="" />
          <span>Heina<span class="faze-wordmark-dot">.</span></span>
        </router-link>
        <button-icon @click.native="go('back')"
          ><svg-icon icon-class="arrow-left"
        /></button-icon>
        <button-icon @click.native="go('forward')"
          ><svg-icon icon-class="arrow-right"
        /></button-icon>
      </div>
      <div class="navigation-links">
        <router-link to="/workbench" :class="{ active: $route.name === 'workbench' }">工作台</router-link>
        <router-link to="/notes" :class="{ active: ['notes', 'originalNote'].includes($route.name) }">乐评</router-link>
        <router-link to="/" :class="{ active: $route.name === 'home' }">{{
          $t('nav.home')
        }}</router-link>
        <router-link
          to="/explore"
          :class="{ active: $route.name === 'explore' }"
          >{{ $t('nav.explore') }}</router-link
        >
        <router-link
          to="/library"
          :class="{ active: $route.name === 'library' }"
          >{{ $t('nav.library') }}</router-link
        >
      </div>
      <div class="right-part">
        <form class="search-box" role="search" @submit.prevent="doSearch">
          <button type="submit" :aria-label="$t('nav.search')">
            <svg-icon icon-class="search" aria-hidden="true" />
          </button>
          <input
            ref="searchInput"
            v-model="keywords"
            type="search"
            :aria-label="$t('nav.search')"
            :placeholder="$t('nav.search')"
            enterkeyhint="search"
          />
        </form>
        <img
          class="avatar"
          :src="avatarUrl"
          loading="lazy"
          @click="showUserProfileMenu"
        />
      </div>
    </nav>

    <ContextMenu ref="userProfileMenu">
      <div class="item" @click="toSettings">
        <svg-icon icon-class="settings" />
        {{ $t('library.userProfileMenu.settings') }}
      </div>
      <div v-if="!isLooseLoggedIn" class="item" @click="toLogin">
        <svg-icon icon-class="login" />
        {{ $t('login.login') }}
      </div>
      <div v-if="isLooseLoggedIn" class="item" @click="logout">
        <svg-icon icon-class="logout" />
        {{ $t('library.userProfileMenu.logout') }}
      </div>
      <hr />
      <div class="item" @click="toGitHub">
        <svg-icon icon-class="github" />
        {{ $t('nav.github') }}
      </div>
    </ContextMenu>
  </div>
</template>

<script>
import { mapState } from 'vuex';
import { isLooseLoggedIn, doLogout } from '@/utils/auth';

// import icons for win32 title bar
// icons by https://github.com/microsoft/vscode-codicons
import 'vscode-codicons/dist/codicon.css';

import Win32Titlebar from '@/components/Win32Titlebar.vue';
import LinuxTitlebar from '@/components/LinuxTitlebar.vue';
import ContextMenu from '@/components/ContextMenu.vue';
import ButtonIcon from '@/components/ButtonIcon.vue';

export default {
  name: 'Navbar',
  components: {
    Win32Titlebar,
    LinuxTitlebar,
    ButtonIcon,
    ContextMenu,
  },
  data() {
    return {
      langs: ['zh-CN', 'zh-TW', 'en', 'tr'],
      keywords: '',
      enableWin32Titlebar: false,
      enableLinuxTitlebar: false,
    };
  },
  computed: {
    ...mapState(['settings', 'data']),
    isLooseLoggedIn() {
      return isLooseLoggedIn();
    },
    avatarUrl() {
      return this.data?.user?.avatarUrl && this.isLooseLoggedIn
        ? `${this.data?.user?.avatarUrl}?param=512y512`
        : '/heina-mark.svg';
    },
    hasCustomTitlebar() {
      return this.enableWin32Titlebar || this.enableLinuxTitlebar;
    },
  },
  created() {
    if (process.platform === 'win32') {
      this.enableWin32Titlebar = true;
    } else if (
      process.platform === 'linux' &&
      this.settings.linuxEnableCustomTitlebar
    ) {
      this.enableLinuxTitlebar = true;
    }
  },
  methods: {
    go(where) {
      if (where === 'back') this.$router.backWithinApp();
      else this.$router.forward();
    },
    doSearch() {
      const keywords = this.keywords.trim();
      if (!keywords) {
        this.$refs.searchInput.focus();
        return;
      }
      if (this.$route.name !== 'search' || this.$route.params.keywords !== keywords) {
        this.$router.push({ name: 'search', params: { keywords } });
      }
    },
    showUserProfileMenu(e) {
      this.$refs.userProfileMenu.openMenu(e);
    },
    logout() {
      if (!confirm('确定要退出登录吗？')) return;
      doLogout();
      this.$router.push({ name: 'home' });
    },
    toSettings() {
      this.$router.push({ name: 'settings' });
    },
    toGitHub() {
      window.open('https://github.com/qier222/YesPlayMusic');
    },
    toLogin() {
      if (process.env.IS_ELECTRON === true) {
        this.$router.push({ name: 'loginAccount' });
      } else {
        this.$router.push({ name: 'login' });
      }
    },
  },
};
</script>

<style lang="scss" scoped>
nav {
  position: fixed;
  top: 0;
  right: 0;
  left: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 64px;
  padding: {
    right: 10vw;
    left: 10vw;
  }
  backdrop-filter: saturate(180%) blur(20px);

  background-color: var(--color-navbar-bg);
  z-index: 100;
  -webkit-app-region: drag;
}

@media (max-width: 1336px) {
  nav {
    padding: 0 clamp(24px, 5vw, 90px);
  }
}

@supports (-moz-appearance: none) {
  nav {
    background-color: var(--color-body-bg);
  }
}

nav.has-custom-titlebar {
  padding-top: 20px;
  -webkit-app-region: no-drag;
}

.navigation-buttons {
  flex: 1;
  display: flex;
  align-items: center;
  .svg-icon {
    height: 24px;
    width: 24px;
  }
  button {
    -webkit-app-region: no-drag;
  }
}
@media (max-width: 970px) {
  .navigation-buttons {
    flex: unset;
  }
}

.navigation-links {
  flex: 1;
  display: flex;
  justify-content: center;
  text-transform: uppercase;
  white-space: nowrap;
  user-select: none;
  a {
    -webkit-app-region: no-drag;
    font-size: 18px;
    font-weight: 700;
    text-decoration: none;
    border-radius: 6px;
    padding: 6px 10px;
    color: var(--color-text);
    transition: 0.2s;
    -webkit-user-drag: none;
    margin: {
      right: clamp(2px, 0.55vw, 9px);
      left: clamp(2px, 0.55vw, 9px);
    }
    &:hover {
      background: var(--color-secondary-bg-for-transparent);
    }
    &:active {
      transform: scale(0.92);
      transition: 0.2s;
    }
  }
  a.active {
    color: var(--color-primary);
  }
}

@media (min-width: 768px) and (max-width: 970px) {
  .navigation-links a {
    font-size: 16px;
    padding-inline: 6px;
    margin-inline: 3px;
  }
}

.search-box {
  display: flex;
  align-items: center;
  width: clamp(152px, 15vw, 190px);
  height: 32px;
  border: 1px solid transparent;
  border-radius: 16px;
  background: var(--color-secondary-bg-for-transparent);
  transition: border-color .18s ease, box-shadow .18s ease;
  -webkit-app-region: no-drag;

  &:focus-within {
    border-color: color-mix(in srgb, var(--color-text) 42%, transparent);
    box-shadow: 0 0 0 2px var(--color-secondary-bg-for-transparent);
  }

  button {
    display: grid;
    place-items: center;
    flex: 0 0 30px;
    height: 100%;
    padding: 0;
    border-radius: 50%;
    color: var(--color-text);
    cursor: pointer;

    &:focus-visible { outline-offset: -2px; }
  }

  .svg-icon {
    width: 14px;
    height: 14px;
    opacity: .6;
  }

  input {
    flex: 1;
    min-width: 0;
    width: 100%;
    height: 100%;
    padding: 0 9px 0 0;
    border: 0;
    background: transparent;
    font: inherit;
    font-size: 14px;
    color: var(--color-text);

    &:focus-visible { outline: none; }
    &::placeholder { color: var(--color-text); opacity: .56; }
  }
}

@media (max-width: 767px) {
  .search-box {
    width: 132px;
    height: 34px;
    border-radius: 17px;

    input { font-size: 16px; }
  }
}

.right-part {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  .avatar {
    user-select: none;
    height: 30px;
    margin-left: 12px;
    vertical-align: -7px;
    border-radius: 50%;
    cursor: pointer;
    -webkit-app-region: no-drag;
    -webkit-user-drag: none;
    &:hover {
      filter: brightness(80%);
    }
  }
}
</style>
