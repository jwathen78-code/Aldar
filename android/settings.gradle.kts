pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "HecateS25Ultra"

// Independently installable & updatable APKs + shared IPC contract
include(":bridge-contract")
include(":dpc")
include(":launcher")
