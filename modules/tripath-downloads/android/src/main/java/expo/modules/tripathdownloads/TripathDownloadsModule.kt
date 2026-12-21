package expo.modules.tripathdownloads

import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Puts a file into Download/Tripath through MediaStore (#121), the way
 * browsers save downloads: no permission and no folder picker on Android 10+.
 * Older Android has no MediaStore.Downloads; the app falls back to the
 * folder picker there.
 */
class TripathDownloadsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TripathDownloads")

    Constant("isSupported") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }

    // sourceUri: a file:// URI in the app's own storage (the PDF in the cache).
    AsyncFunction("saveToDownloads") { sourceUri: String, fileName: String, mimeType: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        throw CodedException("ERR_UNSUPPORTED", "Downloads needs Android 10 or later", null)
      }
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val source = File(Uri.parse(sourceUri).path ?: throw CodedException("ERR_SOURCE", "Bad source URI", null))
      val resolver = context.contentResolver

      val values = ContentValues().apply {
        put(MediaStore.Downloads.DISPLAY_NAME, fileName)
        put(MediaStore.Downloads.MIME_TYPE, mimeType)
        put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/Tripath")
        put(MediaStore.Downloads.IS_PENDING, 1)
      }
      val target = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
        ?: throw CodedException("ERR_INSERT", "Could not create the download", null)

      try {
        val output = resolver.openOutputStream(target)
          ?: throw CodedException("ERR_WRITE", "Could not open the download", null)
        output.use { out -> source.inputStream().use { it.copyTo(out) } }
        resolver.update(target, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
      } catch (e: Exception) {
        resolver.delete(target, null, null)
        throw e
      }

      // Android renames a taken name ("Trip (1).pdf"); report the real one.
      var savedName = fileName
      resolver.query(target, arrayOf(MediaStore.Downloads.DISPLAY_NAME), null, null, null)?.use { cursor ->
        if (cursor.moveToFirst()) savedName = cursor.getString(0)
      }
      mapOf("uri" to target.toString(), "name" to savedName)
    }

    // Opens a saved download in the phone's PDF viewer; false if none can open it.
    AsyncFunction("openFile") { uri: String, mimeType: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(Uri.parse(uri), mimeType)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        context.startActivity(intent)
        true
      } catch (e: Exception) {
        false
      }
    }
  }
}
