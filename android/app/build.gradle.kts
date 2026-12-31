import javax.inject.Inject

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// ---------------------------------------------------------------------------
// Web asset pipeline: build the Vite app in ../static and copy dist/ into
// app/src/main/assets/web (shipped inside the APK).
// Pass -PskipWebBuild=true to reuse an existing ../static/dist.
// ---------------------------------------------------------------------------
val staticDir = rootProject.file("../static")
val webAssetsDir = file("src/main/assets/web")
val skipWebBuild = (project.findProperty("skipWebBuild") as String?) == "true"
val isWindows = System.getProperty("os.name").lowercase().contains("windows")
val npm = if (isWindows) "npm.cmd" else "npm"

abstract class NpmTask : DefaultTask() {
    @get:Inject
    abstract val execOps: ExecOperations

    @get:Input
    abstract val workDir: Property<String>

    @get:Input
    abstract val npmCommand: Property<String>

    @get:Input
    var npmArgs: List<String> = emptyList()

    @TaskAction
    fun run() {
        execOps.exec {
            workingDir = File(workDir.get())
            commandLine(listOf(npmCommand.get()) + npmArgs)
        }
    }
}

val npmInstall by tasks.registering(NpmTask::class) {
    group = "build"
    description = "Installs the static web app dependencies."
    workDir.set(staticDir.absolutePath)
    npmCommand.set(npm)
    npmArgs = listOf("ci", "--no-audit", "--no-fund")
}

val npmBuild by tasks.registering(NpmTask::class) {
    group = "build"
    description = "Builds the static 8Up web app with Vite."
    dependsOn(npmInstall)
    workDir.set(staticDir.absolutePath)
    npmCommand.set(npm)
    npmArgs = listOf("run", "build")
}

val syncWebAssets by tasks.registering(Copy::class) {
    group = "build"
    description = "Copies static/dist into the Android app assets."
    if (!skipWebBuild) {
        dependsOn(npmBuild)
    }
    from(File(staticDir, "dist"))
    into(webAssetsDir)

    // Always refresh the asset folder so a stale dist can never be packaged.
    outputs.upToDateWhen { false }

    doFirst {
        webAssetsDir.deleteRecursively()
        webAssetsDir.mkdirs()
    }
}

tasks.named("preBuild") {
    dependsOn(syncWebAssets)
}

android {
    namespace = "com.hybridstack.eightup"
    compileSdk = 37
    compileSdkMinor = 0

    defaultConfig {
        applicationId = "com.hybridstack.eightup"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1.0.0"
    }

    signingConfigs {
        // Release signing is supplied from the environment (never committed):
        //   EIGHTUP_KEYSTORE_FILE, EIGHTUP_KEYSTORE_PASSWORD, EIGHTUP_KEY_ALIAS
        // When they are absent the release build stays unsigned, so CI and
        // local debug builds keep working without a keystore.
        val keystorePath = System.getenv("EIGHTUP_KEYSTORE_FILE")
        val keystorePassword = System.getenv("EIGHTUP_KEYSTORE_PASSWORD")
        val keyAlias = System.getenv("EIGHTUP_KEY_ALIAS") ?: "eightup"
        if (!keystorePath.isNullOrBlank() && !keystorePassword.isNullOrBlank()) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = keystorePassword
                this.keyAlias = keyAlias
                keyPassword = keystorePassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.findByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
